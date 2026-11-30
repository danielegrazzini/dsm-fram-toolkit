#!/usr/bin/env node
/**
 * febs_engine_equivalence.js — dsm-fram-toolkit verification
 * -----------------------------------------------------------
 * Checks that engine/febs_engine.js computes exactly what the FEBS Simulator
 * computes. The simulator's own code (helpers, FEBS MATH CORE, computeIRR,
 * getEffectiveFreq, the JSON import and the sampling loop of runSim) is
 * extracted verbatim from the HTML file and run headless; the module and the
 * extracted code are fed the same seeded random sequence, and every result
 * must be identical to the last bit (no tolerance).
 *
 * The test checks identity only: it prints no study result (no IRR ranking).
 *
 * Usage:  node tests/febs_engine_equivalence.js [simulators/FEBS_Simulator_v6.0.2.html]
 * Requires: Node >= 14. No dependencies, no browser.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BE = require('../engine/be_engine.js');
const FEBS = require('../engine/febs_engine.js');

const ROOT = path.join(__dirname, '..');
const htmlPath = process.argv[2] || path.join(ROOT, 'simulators', 'FEBS_Simulator_v6.0.2.html');
const html = fs.readFileSync(htmlPath, 'utf8');

// ── simulator code, verbatim ──────────────────────────────────────────────
const grab = (re, what) => { const m = html.match(re); if (!m) { console.error('FAIL: ' + what + ' not found in ' + htmlPath); process.exit(1); } return m[0]; };
const helpers = ['triICDF', 'phiInv', 'phi', 'erf', 'corrU', 'lhs', 'stable']
  .map(f => grab(new RegExp('\\nfunction ' + f + '\\(.*?\\n'), f)).join('');
const core = grab(/\/\/ ═══ FEBS MATH CORE[\s\S]*?return\{S,C,gantt,freq:freq_run\};\n\}/, 'FEBS MATH CORE');
const irr = grab(/function computeIRR\(S_map,freq_vec,r\)\{[\s\S]*?\n  return IRR;\n\}/, 'computeIRR');
const effFreq = grab(/function getEffectiveFreq\(mcFreq, r\)\{[\s\S]*?\n  return mcFreq;\n\}/, 'getEffectiveFreq');
const importBody = grab(/N = data\.activities\.length;[\s\S]*?impactM\[r\]\[c\] = \(key in ip\) \? \+ip\[key\] : 0\.5;\n        \}/, 'JSON import');
const loop = grab(/const n=Math\.min\(CHUNK,rMax-r\);\n    const us=lhs\(n,N\),uc=lhs\(n,N\);[\s\S]*?if\(r>=200&&stable\(simS,100,0\.01\)\)stab=true;/, 'runSim sampling loop');

// The simulator code runs in its own context, with Math.random replaced by a seeded generator.
function simulatorContext(seed, model, weights, empFreq) {
  const M = Object.create(Math); M.random = BE.seededRng(seed);
  const ctx = vm.createContext({ Array, Object, Infinity, isFinite, Number });
  ctx.Math = M;
  vm.runInContext(helpers + '\n' + core + '\n' + irr + '\n' + effFreq + `
    var N = 0, fns = [], dsmB = [], tensorM = [], impactM = [], W_ = [], useEmpFreq = false, empiricalFreq = [];
    function getWeights(){ return W_; }
    function importModel(data){ ${importBody}
      return { acts: fns.map(f => ({ bs: f.bs, ms: f.ms, ws: f.ws, bc: f.bc, mc: f.mc, wc: f.wc, ic: f.ic })),
               dsm: dsmB, tensor: tensorM, impact: impactM }; }
    function runLoop(febs, rMax, rho){
      const P_mat=Array.from({length:N},()=>new Array(N).fill(0));
      Object.entries(febs.P).forEach(([key,val])=>{const[ii,j]=key.split(',').map(Number);P_mat[ii][j]=val;});
      let simS=[],simC=[],ganttD=[];
      const cumFreq=new Array(N).fill(0);
      const CHUNK=40;let r=0,stab=false;
      while(r<rMax&&!stab){ ${loop} }
      const IRR=computeIRR(febs.S,getEffectiveFreq(cumFreq,r),r);
      return {S:simS,C:simC,runs:simS.length,stable:stab,gantt:ganttD,freq:cumFreq,IRR};
    }`, ctx);
  if (model) {
    ctx.N = model.acts.length;
    ctx.fns = model.acts; ctx.dsmB = model.dsm; ctx.tensorM = model.tensor; ctx.impactM = model.impact;
  }
  ctx.W_ = weights || FEBS.UNIFORM;
  if (empFreq) { ctx.useEmpFreq = true; ctx.empiricalFreq = empFreq; }
  return ctx;
}

let fails = 0;
function check(label, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? '  —  ' + detail : ''}`);
  if (!ok) fails++;
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const load = f => JSON.parse(fs.readFileSync(path.join(ROOT, 'data', f), 'utf8'));
const W_CONTROL = [0.1, 0.1, 0.1, 0.1, 0.5, 0.1], W_TIME = [0.1, 0.1, 0.1, 0.1, 0.1, 0.5];

// 1. Helpers: the FEBS simulator's copies against the module's (shared with B-E)
{
  const ctx = simulatorContext(3);
  let diff = 0, cnt = 0;
  for (let k = 1; k < 1000; k++) {
    const u = k / 1000;
    for (const [a, b] of [[BE.triICDF(u, 2, 5, 9), ctx.triICDF(u, 2, 5, 9)], [BE.phiInv(u), ctx.phiInv(u)],
      [BE.phi(4 * u - 2), ctx.phi(4 * u - 2)], [BE.corrU(u, 1 - u, 0.9), ctx.corrU(u, 1 - u, 0.9)]]) { cnt++; if (a !== b) diff++; }
  }
  check('helpers identical to the FEBS simulator\'s copies', diff === 0, `${cnt} values, ${diff} differences`);
  check('lhs(40, 14) identical with the same seed', same(BE.lhs(40, 14, BE.seededRng(3)), ctx.lhs(40, 14)));
}

// 2. JSON import: same model as the simulator, data files and a sparse file with defaults
{
  const sparse = { _schema: 'dsm-fram-toolkit-v1', activities: [{ name: 'A' }, { name: 'B', bcv: 2 }, { name: 'C', ic: 0.3 }],
    m_pairs: { '2,1': [0.2, 0.4, 0.6, 0.8, 1, 0], '3,2': [1, 1] }, impact_pairs: { '3,2': 0.25 } };
  for (const [name, data] of [['UCAV_FEBS_full_v1.json', load('UCAV_FEBS_full_v1.json')],
    ['UCAV_FEBS_reduction_test2.json', load('UCAV_FEBS_reduction_test2.json')],
    ['UCAV_source_verified_S12.json', load('UCAV_source_verified_S12.json')], ['sparse file (defaults)', sparse]]) {
    const ctx = simulatorContext(1);
    check(`modelFromJSON identical to the simulator import: ${name}`, same(FEBS.modelFromJSON(data), ctx.importModel(JSON.parse(JSON.stringify(data)))));
  }
}

const MODEL = FEBS.modelFromJSON(load('UCAV_FEBS_full_v1.json'));
const N = MODEL.acts.length;

// 3. FEBS pipeline (norms, threshold, exponent, probabilities) over a grid of settings
{
  const ctx = simulatorContext(1, MODEL);
  let cases = 0, ok = true;
  for (const w of [FEBS.UNIFORM, W_CONTROL, W_TIME]) for (const p of [1, 10, 25, 50, 60, 75, 90])
    for (const beta of [1, 1.5, 2, 3]) for (const pbase of [0.3, 0.5, 1]) {
      ctx.W_ = w; cases++;
      if (!same(FEBS.init(MODEL, p, beta, pbase, w), ctx.febsInit(p, beta, pbase))) ok = false;
    }
  check('init (norm, theta, S, P, active pairs) identical', ok, `${cases} settings: 3 weight vectors x 7 percentiles x 4 beta x 3 Pbase`);
}

// 4. Single runs and IRR
{
  const ctx = simulatorContext(21, MODEL);
  const f = FEBS.init(MODEL, 25, 1.5, 0.5), P_mat = FEBS.probabilityMatrix(N, f.P);
  const rngB = BE.seededRng(21), uGen = BE.seededRng(77);
  let ok = true; const runs = 500;
  for (let r = 0; r < runs && ok; r++) {
    const us = Array.from({ length: N }, () => uGen()), uc = Array.from({ length: N }, () => uGen());
    if (!same(FEBS.singleRun(MODEL, P_mat, us, uc, 0.9, r === 0, { rng: rngB }), ctx.singleRun(P_mat, us, uc, 0.9, r === 0))) ok = false;
  }
  check(`singleRun on UCAV (p=25, beta=1.5, Pbase=0.5): ${runs} runs identical (S, C, Gantt, freq)`, ok);
  const freq = Array.from({ length: N }, (_, i) => (i * 37) % 11);
  check('computeIRR identical (structural and with frequencies)',
    same(FEBS.computeIRR(MODEL, f.S, new Array(N).fill(0), 1000), ctx.computeIRR(f.S, new Array(N).fill(0), 1000)) &&
    same(FEBS.computeIRR(MODEL, f.S, freq, 500), ctx.computeIRR(f.S, freq, 500)));
}

// 5. Whole Monte Carlo campaigns, including IRR
for (const [label, p, beta, pbase, w, emp] of [
  ['uniform weights, p=25, beta=1.5, Pbase=0.5', 25, 1.5, 0.5, FEBS.UNIFORM, null],
  ['w_control, p=25, beta=1.5, Pbase=0.5', 25, 1.5, 0.5, W_CONTROL, null],
  ['w_time, p=25, beta=1.5, Pbase=0.5', 25, 1.5, 0.5, W_TIME, null],
  ['uniform weights, p=75, beta=1, Pbase=1', 75, 1, 1, FEBS.UNIFORM, null],
  ['empirical frequencies, p=50, beta=2, Pbase=0.5', 50, 2, 0.5, FEBS.UNIFORM, Array.from({ length: 14 }, (_, i) => (i % 4) * 0.05)]]) {
  const seed = 2026;
  const ctx = simulatorContext(seed, MODEL, w, emp);
  const a = FEBS.simulate(MODEL, { p, beta, pbase, weights: w, runs: 1000, rho: 0.9, empiricalFreq: emp || undefined, rng: BE.seededRng(seed) });
  const b = ctx.runLoop(ctx.febsInit(p, beta, pbase), 1000, 0.9);
  const { febs, ...aRest } = a;
  check(`simulate: ${label}`, same(aRest, b), `${a.runs} runs identical${a.stable ? ' (stopped by stability)' : ''}, IRR identical (${a.IRR.length} values)`);
}

// 6. Negative control: the comparison must detect a difference when one exists
{
  const ctx = simulatorContext(2026, MODEL);
  const a = FEBS.simulate(MODEL, { p: 25, beta: 1.5, pbase: 0.5, runs: 200, rng: BE.seededRng(2026) });
  const b = ctx.runLoop(ctx.febsInit(25, 2, 0.5), 200, 0.9);
  const { febs, ...aRest } = a;
  check('negative control: a different beta is detected as a difference', !same(aRest, b));
}

console.log(fails === 0 ? '✓ ALL CHECKS PASSED — engine module identical to the simulator' : `✗ ${fails} CHECK(S) FAILED`);
process.exit(fails === 0 ? 0 : 1);
