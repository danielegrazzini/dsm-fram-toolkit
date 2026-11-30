#!/usr/bin/env node
/**
 * febs_be_reduction_equivalence.js — dsm-fram-toolkit verification
 * -----------------------------------------------------------------
 * Demonstrates the FEBS -> B-E reduction (FEBS paper Sec. 3.7) numerically on
 * the UCAV case: with uniform tensor components equal to the B-E rework
 * probabilities, beta = 1, threshold percentile p = 1 and Pbase = max(DSM1),
 * the FEBS pipeline reproduces P_ij = DSM1_ij exactly and the FEBS Monte
 * Carlo engine is statistically equivalent to the B-E engine.
 *
 * Both engines are the standalone modules (engine/febs_engine.js and
 * engine/be_engine.js), proven identical to the simulators by
 * tests/febs_engine_equivalence.js and tests/be_engine_equivalence.js.
 * The reduction dataset is derived from the verified UCAV matrices in
 * data/UCAV_source_verified_S12.json (impact of the empty cell (5,8) = 0, as
 * in the simulators). Mirror configuration and strong-equivalence thresholds
 * follow PREREG_U4, Amendment 1 (18 Jul 2026):
 *   |dE[C]| <= 2.0   |dE[S]| <= 0.4   |d sigma_C| <= 1.5   |d sigma_S| <= 0.3
 *
 * Usage:  node tests/febs_be_reduction_equivalence.js
 * Requires: Node >= 14. No dependencies, no browser.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const BE = require('../engine/be_engine.js');
const FEBS = require('../engine/febs_engine.js');

// ── reduction dataset derived from the verified B-E matrices ──
const d = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'UCAV_source_verified_S12.json'), 'utf8'));
const N = d.activities.length;
const ACTS = d.activities.map(a => ({ bs: a.bcv, ms: a.mlv, ws: a.wcv, bc: a.cost_bcv, mc: a.cost_mlv, wc: a.cost_wcv, ic: a.ic }));
const PROB = Array.from({ length: N }, (_, i) => Array.from({ length: N }, (_, j) => d.prob_pairs[`${i + 1},${j + 1}`] ?? 0));
const IMP = Array.from({ length: N }, (_, i) => Array.from({ length: N }, (_, j) => d.impact_pairs[`${i + 1},${j + 1}`] ?? 0));
const MODEL = {
  acts: ACTS,
  dsm: PROB.map(row => row.map(v => (v > 0 ? 1 : 0))),
  tensor: PROB.map(row => row.map(v => (v > 0 ? new Array(6).fill(v) : null))),
  impact: IMP
};

// ── FEBS pipeline in degenerate configuration (uniform weights 1/6) ──
const cfg = FEBS.init(MODEL, 1, 1.0, 0.5);
const P2D = FEBS.probabilityMatrix(N, cfg.P);
let maxdev = 0;
for (let a = 0; a < N; a++) for (let b = 0; b < N; b++) maxdev = Math.max(maxdev, Math.abs(P2D[a][b] - PROB[a][b]));
console.log(`P(FEBS reduced) vs DSM1: max deviation = ${maxdev.toExponential(2)} (must be < 1e-12) — active pairs: ${cfg.activePairs}`);
if (maxdev >= 1e-12) { console.error('FAIL: reduction mapping is not exact'); process.exit(1); }

// ── twin Monte Carlo campaigns ──
// B-E mirror: full radius including the triggering cycle (FEBS semantics).
const RHO = 0.9, R = 5000, NREP = 5;
function campaign(engine) {
  const allS = [], allC = [];
  for (let rep = 0; rep < NREP; rep++) {
    const us = BE.lhs(R, N), uc = BE.lhs(R, N);   // independent per-activity sampling (both sides)
    for (let i = 0; i < R; i++) {
      const res = engine === 'febs'
        ? FEBS.singleRun(MODEL, P2D, us[i], uc[i], RHO, false)
        : BE.singleRunWith(us[i], uc[i], RHO, false, N, ACTS, PROB, IMP, { fullRadius: true });
      allS.push(res.S); allC.push(res.C);
    }
  }
  return BE.summary(allS, allC);
}
const A = campaign('febs'), B = campaign('be');

let fails = 0;
function check(label, dlt, tol) {
  const ok = Math.abs(dlt) <= tol;
  console.log(`${ok ? 'PASS' : 'FAIL'}  delta ${label} = ${dlt >= 0 ? '+' : ''}${dlt.toFixed(3)} (tol ±${tol})`);
  if (!ok) fails++;
}
console.log(`FEBS reduced : E[C]=${A.EC.toFixed(2)} sC=${A.sC.toFixed(2)} E[S]=${A.ES.toFixed(2)} sS=${A.sS.toFixed(3)}`);
console.log(`B-E mirror   : E[C]=${B.EC.toFixed(2)} sC=${B.sC.toFixed(2)} E[S]=${B.ES.toFixed(2)} sS=${B.sS.toFixed(3)}`);
check('E[C]', A.EC - B.EC, 2.0);
check('E[S]', A.ES - B.ES, 0.4);
check('sigma_C', A.sC - B.sC, 1.5);
check('sigma_S', A.sS - B.sS, 0.3);
console.log(fails === 0 ? '✓ ALL CHECKS PASSED — strong equivalence' : `✗ ${fails} CHECK(S) FAILED`);
process.exit(fails === 0 ? 0 : 1);
