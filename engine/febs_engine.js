/**
 * febs_engine.js — FRAM-Extended Browning-Eppinger Simulation (FEBS) engine
 * -------------------------------------------------------------------------
 * Part of dsm-fram-toolkit (MIT licence).
 *
 * This module is the computation engine of the FEBS Simulator
 * (simulators/FEBS_Simulator_v6.0.2.html: "FEBS MATH CORE" block, computeIRR
 * and the sampling loop of runSim), written as a standalone module so that it
 * can be used from code and tested directly. It is a faithful transcription;
 * the only changes are of form:
 *   - the model (activities, binary DSM, coupling tensor, impacts) and the
 *     aspect weights are passed as arguments instead of global variables;
 *   - the random-number generator is a parameter (`rng`, default Math.random).
 * The distribution helpers (triICDF, corrU, lhs, stable) are byte-identical in
 * the FEBS and B-E simulators and are taken from engine/be_engine.js.
 * Given the same sequence of random numbers it produces exactly the same
 * results as the simulator: tests/febs_engine_equivalence.js checks this.
 *
 * The model:
 *   acts[i]      = {bs, ms, ws, bc, mc, wc, ic}  duration/cost triples, learning curve
 *   dsm[i][j]    = 0|1     activity i depends on activity j (row depends on column)
 *   tensor[i][j] = [cI, cO, cP, cR, cC, cT] or null   six-aspect coupling vector
 *   impact[i][j] = 0..1    rework impact
 * All indices are 0-based.
 *
 * Node: const FEBS = require('./engine/febs_engine.js');
 * Browser: load be_engine.js first, then febs_engine.js (global `FEBSEngine`).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./be_engine.js'));
  else root.FEBSEngine = factory(root.BEEngine);
}(typeof self !== 'undefined' ? self : this, function (BE) {
  'use strict';
  const { triICDF, corrU, lhs, stable } = BE;
  const UNIFORM = [1 / 6, 1 / 6, 1 / 6, 1 / 6, 1 / 6, 1 / 6];

  /**
   * FEBS pipeline: weighted Euclidean norm of each coupling vector, dormancy
   * threshold theta at percentile p of the norms, resonance exponent beta,
   * normalisation to rework probabilities with maximum pbase.
   * Returns {norms, S, P, theta, Smax, activePairs, pairs, p, b, pb}, with
   * pairs keyed "i,j" (0-based), or null if no pair has a non-zero vector.
   */
  function init(model, p_pct, beta, pbase, weights = UNIFORM) {
    const N = model.acts.length, tensorM = model.tensor, w = weights;
    const norms = {}, pairs = [];
    for (let ii = 0; ii < N; ii++) for (let j = 0; j < N; j++) {
      if (ii === j) continue;
      const c = tensorM[ii][j];
      if (!c || c.every(v => v === 0)) continue;
      const norm = Math.sqrt(c.reduce((s, ck, k) => s + w[k] * ck * ck, 0));
      if (norm > 0) { norms[`${ii},${j}`] = norm; pairs.push({ i: ii, j, norm }); }
    }
    if (pairs.length === 0) return null;
    const sn = pairs.map(p => p.norm).sort((a, b) => a - b);
    const ti = Math.floor((p_pct / 100) * sn.length);
    const theta = sn[Math.min(ti, sn.length - 1)];
    const S = {};
    pairs.forEach(({ i: ii, j, norm }) => { S[`${ii},${j}`] = norm >= theta ? Math.pow(norm, beta) : 0; });
    const Smax = Math.max(...Object.values(S));
    const P = {};
    pairs.forEach(({ i: ii, j }) => { const k = `${ii},${j}`; P[k] = Smax > 0 ? pbase * (S[k] / Smax) : 0; });
    const activePairs = Object.values(S).filter(s => s > 0).length;
    return { norms, S, P, theta, Smax, activePairs, pairs, p: p_pct, b: beta, pb: pbase };
  }

  /** Probability matrix from the "i,j" map returned by init. */
  function probabilityMatrix(N, P) {
    const P_mat = Array.from({ length: N }, () => new Array(N).fill(0));
    Object.entries(P).forEach(([key, val]) => { const [ii, j] = key.split(',').map(Number); P_mat[ii][j] = val; });
    return P_mat;
  }

  /**
   * Work policy: sequencing follows the binary DSM, as in B-E 2002. The
   * threshold theta gates rework probabilities only; a dormant coupling does
   * not remove the precedence constraint declared in the DSM.
   */
  function banding(model, W, WN) {
    const N = model.acts.length, dsmB = model.dsm;
    for (let ii = 0; ii < N; ii++) WN[ii] = false;
    let f = -1;
    for (let ii = 0; ii < N; ii++) { if (W[ii] > 0) { WN[ii] = true; f = ii; break; } }
    if (f < 0) return;
    for (let j = f + 1; j < N; j++) {
      if (W[j] > 0) {
        let ok = true;
        for (let k = f; k < j; k++) { if ((dsmB[j] && dsmB[j][k]) && W[k] > 0) { ok = false; break; } }
        if (ok) WN[j] = true; else break;
      }
    }
  }

  /**
   * One run of the process model with rework probabilities P_mat.
   * Returns {S, C, gantt, freq}: duration, cost, Gantt trace (or null) and the
   * number of rework events per activity in this run.
   */
  function singleRun(model, P_mat, u_s, u_c, rho, rec, opts = {}) {
    const rng = opts.rng || Math.random;
    const N = model.acts.length, fns = model.acts, impactM = model.impact;
    const W = new Array(N).fill(1), WN = new Array(N).fill(false);
    const ActS = fns.map((f, ii) => triICDF(u_s[ii], f.bs, f.ms, f.ws));
    const ActC = fns.map((f, ii) => triICDF(corrU(u_s[ii], u_c[ii], rho), f.bc, f.mc, f.wc));
    const Wdone = new Array(N).fill(0);
    const freq_run = new Array(N).fill(0);
    let S = 0, gantt = rec ? Array.from({ length: N }, () => []) : null;
    const maxS = ActS.reduce((a, b) => a + b, 0) * 30;
    while (W.some(w => w > 0) && S < maxS) {
      banding(model, W, WN);
      let minDt = Infinity;
      for (let ii = 0; ii < N; ii++) { if (WN[ii] && ActS[ii] > 0) { const rem = W[ii] * ActS[ii]; if (rem < minDt) minDt = rem; } }
      if (!isFinite(minDt)) break;
      S += minDt;
      const completed = [];
      for (let ii = 0; ii < N; ii++) {
        if (WN[ii]) {
          const frac = minDt / ActS[ii];
          W[ii] = Math.max(0, W[ii] - frac);
          Wdone[ii] += frac;
          if (W[ii] < 0.001) { W[ii] = 0; completed.push(ii); }
        }
        if (gantt) gantt[ii].push(WN[ii] ? +W[ii].toFixed(3) : null);
      }
      for (const ci of completed) {
        for (let j = 0; j < ci; j++) {
          const p = P_mat[j][ci] || 0;
          if (p > 0 && rng() <= p) {
            freq_run[j]++;
            W[j] += impactM[j][ci] * fns[j].ic;
            if (W[j] > 1) W[j] = 0.9;
            // Second-order propagation: only activities with partial or completed
            // work based on j's output (W_k < 1) receive second-order rework.
            for (let k = j + 1; k < N; k++) {
              const p2 = P_mat[k][j] || 0;
              if (p2 > 0 && W[k] < 1 && rng() <= p2) {
                freq_run[k]++;
                W[k] += impactM[k][j] * fns[k].ic;
                if (W[k] > 1) W[k] = 0.9;
              }
            }
          }
        }
      }
    }
    const C = ActC.reduce((s, c, ii) => s + c * Wdone[ii], 0);
    return { S, C, gantt, freq: freq_run };
  }

  /**
   * Functional Resonance Risk Index of each activity:
   * IRR_i = [sum over active couplings j of S_ij * impact_ij] * IC_i * MLV_i * (1 + freq_i / r).
   */
  function computeIRR(model, S_map, freq_vec, r) {
    const N = model.acts.length, fns = model.acts, impactM = model.impact;
    const IRR = new Array(N).fill(0);
    for (let ii = 0; ii < N; ii++) {
      const Ni = [];
      for (let j = 0; j < N; j++) { if (ii !== j) { const k = `${ii},${j}`; if (S_map[k] > 0) Ni.push(j); } }
      const sum_S = Ni.reduce((s, j) => { const k = `${ii},${j}`; return s + (S_map[k] || 0) * (impactM[ii][j] || 0); }, 0);
      const dyn = 1 + (freq_vec[ii] || 0) / r;
      IRR[ii] = sum_S * fns[ii].ic * fns[ii].ms * dyn;
    }
    return IRR;
  }

  /**
   * Monte Carlo campaign as the simulator runs it (runSim): Latin hypercube
   * sampling in chunks of 40 runs, stop at rMax runs or when the stability
   * criterion holds (checked from 200 runs, batch 100, alpha 0.01).
   * options: p, beta, pbase (required); weights (default uniform 1/6);
   * runs (default 1000); rho (default 0.9); empiricalFreq (optional array of
   * freq_i/r supplied by the user, used instead of the simulated frequencies
   * in the IRR); rng (default Math.random).
   * Returns {S, C, runs, stable, gantt, freq, IRR, febs} or null if no pair is active.
   */
  function simulate(model, options) {
    const N = model.acts.length, rng = options.rng || Math.random;
    const rMax = options.runs ?? 1000, rho = options.rho ?? 0.9;
    const febs = init(model, options.p, options.beta, options.pbase, options.weights || UNIFORM);
    if (!febs) return null;
    const P_mat = probabilityMatrix(N, febs.P);
    const simS = [], simC = []; let ganttD = [];
    const cumFreq = new Array(N).fill(0);
    const CHUNK = 40; let r = 0, stab = false;
    while (r < rMax && !stab) {
      const n = Math.min(CHUNK, rMax - r);
      const us = lhs(n, N, rng), uc = lhs(n, N, rng);
      for (let ii = 0; ii < n; ii++) {
        const res = singleRun(model, P_mat, us[ii], uc[ii], rho, r + ii === 0, { rng });
        simS.push(res.S); simC.push(res.C);
        res.freq.forEach((f, idx) => cumFreq[idx] += f);
        if (r + ii === 0) ganttD = res.gantt;
      }
      r += n;
      if (r >= 200 && stable(simS, 100, 0.01)) stab = true;
    }
    const freqForIRR = options.empiricalFreq ? options.empiricalFreq.map(v => v * r) : cumFreq;
    const IRR = computeIRR(model, febs.S, freqForIRR, r);
    return { S: simS, C: simC, runs: simS.length, stable: stab, gantt: ganttD, freq: cumFreq, IRR, febs };
  }

  /**
   * Model from a file in the shared JSON format (docs/json-format.md), built
   * exactly as the simulator's JSON import builds it, with the same defaults:
   * durations 1/2/3, costs equal to durations, learning curve 0.8, binary DSM
   * from m_pairs if binary_dsm is absent, neutral vector 0.5 and impact 0.5
   * for a dependency without data.
   */
  function modelFromJSON(data) {
    const acts = data.activities.map(a => {
      const bs = +(a.bcv ?? a.bs ?? 1), ms = +(a.mlv ?? a.ms ?? 2), ws = +(a.wcv ?? a.ws ?? 3);
      return { bs, ms, ws, bc: +(a.cost_bcv ?? a.bc ?? bs), mc: +(a.cost_mlv ?? a.mc ?? ms), wc: +(a.cost_wcv ?? a.wc ?? ws), ic: +(a.ic ?? 0.8) };
    });
    const N = acts.length, mp = data.m_pairs || {}, ip = data.impact_pairs || {};
    const dsm = Array.from({ length: N }, () => Array(N).fill(0));
    if (Array.isArray(data.binary_dsm)) {
      for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) dsm[r][c] = (data.binary_dsm[r] && data.binary_dsm[r][c]) ? 1 : 0;
    } else {
      Object.keys(mp).forEach(key => {
        const [a, b] = key.split(',').map(Number);
        if (a >= 1 && a <= N && b >= 1 && b <= N && a !== b) dsm[a - 1][b - 1] = 1;
      });
    }
    const tensor = Array.from({ length: N }, () => Array.from({ length: N }, () => [0, 0, 0, 0, 0, 0]));
    const impact = Array.from({ length: N }, () => new Array(N).fill(0));
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      if (r === c || !dsm[r][c]) continue;
      const key = (r + 1) + ',' + (c + 1), v = mp[key];
      tensor[r][c] = (Array.isArray(v) && v.length === 6) ? v.map(Number) : [0.5, 0.5, 0.5, 0.5, 0.5, 0.5];
      impact[r][c] = (key in ip) ? +ip[key] : 0.5;
    }
    return { acts, dsm, tensor, impact };
  }

  return { init, probabilityMatrix, banding, singleRun, computeIRR, simulate, modelFromJSON, UNIFORM };
}));
