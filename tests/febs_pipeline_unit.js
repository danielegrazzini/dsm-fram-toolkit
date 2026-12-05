#!/usr/bin/env node
/**
 * febs_pipeline_unit.js — dsm-fram-toolkit verification
 * ------------------------------------------------------
 * Unit tests of mathematical properties of the FEBS pipeline (weighted
 * norm, dormancy threshold, resonance exponent, probability normalisation),
 * of the single run and of the IRR index, using engine/febs_engine.js (proven
 * identical to the FEBS Simulator by tests/febs_engine_equivalence.js).
 *
 * Every test uses small models built for the purpose, never a case-study
 * dataset: the tests check what the model does, not what it says about a
 * case (see the decision of 30 Nov 2026 in the development log).
 *
 * Usage:  node tests/febs_pipeline_unit.js
 * Requires: Node >= 14. No dependencies, no browser.
 */
'use strict';
const BE = require('../engine/be_engine.js');
const FEBS = require('../engine/febs_engine.js');

let fails = 0, count = 0;
function check(label, ok, detail = '') {
  count++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? '  —  ' + detail : ''}`);
  if (!ok) fails++;
}
const close = (a, b, tol = 1e-12) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b));
const U = FEBS.UNIFORM;

// A chain model: activity i depends on every earlier activity j < i, with given vectors.
function model(n, vec, impact = 0.5) {
  const acts = Array.from({ length: n }, () => ({ bs: 1, ms: 2, ws: 3, bc: 1, mc: 2, wc: 3, ic: 0.8 }));
  const dsm = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (j < i ? 1 : 0)));
  const tensor = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (j < i ? vec(i, j) : [0, 0, 0, 0, 0, 0])));
  const imp = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (j < i ? (typeof impact === 'function' ? impact(i, j) : impact) : 0)));
  return { acts, dsm, tensor, impact: imp };
}
const g = BE.seededRng(123);
const randVec = () => Array.from({ length: 6 }, () => Math.round(g() * 4) / 4);   // FRAME-6 scale {0, .25, .5, .75, 1}

// ── 1. Weighted Euclidean norm ──────────────────────────────────────────────
{
  const c = 0.37, m = model(3, () => new Array(6).fill(c));
  const f = FEBS.init(m, 0, 1, 1);
  check('uniform vector c on all six aspects, weights 1/6: norm equals c (B-E reduction)',
    Object.values(f.norms).every(v => close(v, c)), `c = ${c}`);
}
{
  const v = [0.25, 0.5, 0, 1, 0.75, 0.5], k = 0.4;
  const a = FEBS.init(model(2, () => v), 0, 1, 1).norms['1,0'];
  const b = FEBS.init(model(2, () => v.map(x => k * x)), 0, 1, 1).norms['1,0'];
  check('norm is homogeneous: norm(k c) = k norm(c)', close(b, k * a), `k = ${k}`);
  const w = [0, 0, 0, 1, 0, 0];
  const n4 = FEBS.init(model(2, () => v), 0, 1, 1, w).norms['1,0'];
  check('all weight on one aspect: norm equals that component', close(n4, v[3]), 'weight on R');
  const expected = Math.sqrt(v.reduce((s, x) => s + x * x / 6, 0));
  check('norm with weights 1/6 equals sqrt(sum c_k^2 / 6)', close(a, expected));
}
{
  const m = model(3, (i, j) => (i === 2 && j === 0 ? [0, 0, 0, 0, 0, 0] : [0.5, 0.5, 0.5, 0.5, 0.5, 0.5]));
  const f = FEBS.init(m, 0, 1, 1);
  check('a zero vector is not a coupling: it gets no norm and no probability',
    !('2,0' in f.norms) && !('2,0' in f.P) && f.pairs.length === 2);
}

// ── 2. Dormancy threshold ───────────────────────────────────────────────────
const M8 = model(8, () => randVec().map(x => x || 0.25));   // 28 pairs, non-zero vectors
{
  const f0 = FEBS.init(M8, 0, 1, 1);
  check('p = 0: theta is the smallest norm and every coupling is active',
    close(f0.theta, Math.min(...Object.values(f0.norms))) && f0.activePairs === f0.pairs.length);
  const f100 = FEBS.init(M8, 100, 1, 1), max = Math.max(...Object.values(f100.norms));
  check('p = 100: theta is the largest norm; only couplings at that norm stay active',
    close(f100.theta, max) && f100.activePairs === Object.values(f100.norms).filter(v => v === max).length);
  let prev = Infinity, mono = true;
  for (let p = 0; p <= 100; p += 5) { const a = FEBS.init(M8, p, 1, 1).activePairs; if (a > prev) mono = false; prev = a; }
  check('active couplings never increase as the percentile p increases', mono, 'p = 0, 5, ..., 100');
  const f = FEBS.init(M8, 40, 1.5, 0.5);
  check('a coupling is active exactly when its norm is >= theta',
    Object.entries(f.norms).every(([k, nv]) => (f.S[k] > 0) === (nv >= f.theta)));
  check('dormant couplings have S = 0 and P = 0',
    Object.keys(f.norms).filter(k => f.norms[k] < f.theta).every(k => f.S[k] === 0 && f.P[k] === 0));
}
{
  // exact ties: 6 couplings with identical norm, threshold placed inside the tied group
  const tie = [0.5, 0.5, 0.5, 0.5, 0.5, 0.5];
  const m = model(5, (i, j) => (i + j) % 2 === 0 ? tie : (i === 4 && j === 3 ? [1, 1, 1, 1, 1, 1] : [0.25, 0.25, 0.25, 0.25, 0.25, 0.25]));
  let ok = true;
  for (let p = 0; p <= 100; p += 1) {
    const f = FEBS.init(m, p, 1, 1);
    const st = Object.keys(f.norms).filter(k => f.norms[k] === 0.5).map(k => f.S[k] > 0);
    if (!(st.every(x => x) || st.every(x => !x))) ok = false;
  }
  check('couplings with exactly equal norms are always all active or all dormant', ok, 'p = 0..100');
}

// ── 3. Resonance exponent and normalisation ─────────────────────────────────
for (const beta of [0.5, 1, 1.5, 2, 3]) {
  const f = FEBS.init(M8, 25, beta, 0.6);
  const act = Object.keys(f.S).filter(k => f.S[k] > 0);
  const maxP = Math.max(...act.map(k => f.P[k]));
  const order = act.every(a => act.every(b => f.norms[a] <= f.norms[b] ? f.P[a] <= f.P[b] : true));
  check(`beta = ${beta}: the largest probability equals Pbase and probabilities follow the norm order`, close(maxP, 0.6) && order);
}
{
  const f = FEBS.init(M8, 25, 2, 0.6);
  const act = Object.keys(f.S).filter(k => f.S[k] > 0);
  const nmax = Math.max(...act.map(k => f.norms[k]));
  check('P = Pbase (norm / max norm)^beta for every active coupling',
    act.every(k => close(f.P[k], 0.6 * Math.pow(f.norms[k] / nmax, 2))), 'beta = 2');
  const f1 = FEBS.init(M8, 25, 2, 0.3), f2 = FEBS.init(M8, 25, 2, 0.9);
  check('probabilities scale linearly with Pbase', Object.keys(f1.P).every(k => close(f2.P[k], 3 * f1.P[k])));
  const fa = FEBS.init(M8, 25, 1.7, 0.5), fb = FEBS.init(model(8, (i, j) => M8.tensor[i][j].map(x => 0.3 * x)), 25, 1.7, 0.5);
  check('probabilities are invariant to a common rescaling of all vectors',
    Object.keys(fa.P).every(k => close(fa.P[k], fb.P[k], 1e-9)));
  check('every probability lies in [0, Pbase]', Object.values(fa.P).every(v => v >= 0 && v <= 0.5 + 1e-15));
}

// ── 4. Single run ───────────────────────────────────────────────────────────
{
  const m = model(6, () => [0.5, 0.5, 0.5, 0.5, 0.5, 0.5]);
  const zero = Array.from({ length: 6 }, () => new Array(6).fill(0));
  const rng = BE.seededRng(5);
  let ok = true;
  for (let r = 0; r < 200; r++) {
    const us = Array.from({ length: 6 }, () => rng()), uc = Array.from({ length: 6 }, () => rng());
    const res = FEBS.singleRun(m, zero, us, uc, 0.9, false, { rng });
    const costs = m.acts.map((a, i) => BE.triICDF(BE.corrU(us[i], uc[i], 0.9), a.bc, a.mc, a.wc));
    const durs = m.acts.map((a, i) => BE.triICDF(us[i], a.bs, a.ms, a.ws));
    if (!res.freq.every(x => x === 0) || !close(res.C, costs.reduce((s, x) => s + x, 0), 1e-9) ||
        !close(res.S, durs.reduce((s, x) => s + x, 0), 1e-9)) ok = false;
  }
  check('no rework (all P = 0), chain of dependencies: no rework events, cost = sum of costs, duration = sum of durations', ok, '200 runs');
  const P1 = Array.from({ length: 6 }, (_, i) => Array.from({ length: 6 }, (_, j) => (j < i ? 1 : 0)));
  let ge = true;
  for (let r = 0; r < 200; r++) {
    const us = Array.from({ length: 6 }, () => rng()), uc = Array.from({ length: 6 }, () => rng());
    const a = FEBS.singleRun(m, zero, us, uc, 0.9, false, { rng }), b = FEBS.singleRun(m, P1, us, uc, 0.9, false, { rng });
    if (b.S < a.S - 1e-9 || b.C < a.C - 1e-9) ge = false;
  }
  check('with the same samples, rework never shortens the duration or lowers the cost', ge, '200 paired runs');
  const s1 = FEBS.simulate(m, { p: 0, beta: 1, pbase: 0.5, runs: 300, rng: BE.seededRng(9) });
  const s2 = FEBS.simulate(m, { p: 0, beta: 1, pbase: 0.5, runs: 300, rng: BE.seededRng(9) });
  const s3 = FEBS.simulate(m, { p: 0, beta: 1, pbase: 0.5, runs: 300, rng: BE.seededRng(10) });
  check('same seed gives identical campaigns; a different seed gives a different one',
    JSON.stringify(s1.S) === JSON.stringify(s2.S) && JSON.stringify(s1.S) !== JSON.stringify(s3.S));
}

// ── 5. IRR index ────────────────────────────────────────────────────────────
{
  const m = model(5, (i, j) => (i === 4 ? [0.75, 0.5, 0.5, 0.25, 1, 0.5] : [0.5, 0.25, 0.5, 0.5, 0.25, 0.5]));
  const f = FEBS.init(m, 30, 1.5, 0.5), zero = new Array(5).fill(0);
  const irr = FEBS.computeIRR(m, f.S, zero, 1000);
  check('an activity with no active incoming coupling has IRR = 0', irr[0] === 0, 'first activity of the chain');
  const expected = i => { let s = 0; for (let j = 0; j < 5; j++) if (f.S[`${i},${j}`] > 0) s += f.S[`${i},${j}`] * m.impact[i][j]; return s * m.acts[i].ic * m.acts[i].ms; };
  check('structural IRR (no rework observed) = sum(S_ij impact_ij) IC_i MLV_i', irr.every((v, i) => close(v, expected(i))));
  const m2 = { ...m, impact: m.impact.map(r => r.map(x => 2 * x)) };
  const irr2 = FEBS.computeIRR(m2, f.S, zero, 1000);
  check('IRR scales linearly with the impacts', irr.every((v, i) => close(irr2[i], 2 * v)));
  const freq = [0, 10, 20, 0, 50], r = 100;
  const irr3 = FEBS.computeIRR(m, f.S, freq, r);
  check('dynamic factor: IRR = structural IRR (1 + freq_i / r)', irr.every((v, i) => close(irr3[i], v * (1 + freq[i] / r))));
}

console.log(fails === 0 ? `✓ ALL ${count} CHECKS PASSED` : `✗ ${fails} OF ${count} CHECKS FAILED`);
process.exit(fails === 0 ? 0 : 1);
