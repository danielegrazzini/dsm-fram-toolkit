#!/usr/bin/env python3
"""
sobol_saltelli_convergence.py — dsm-fram-toolkit verification
---------------------------------------------------------------
Checks that the error of the FRAME-Q Sobol-Saltelli estimator decreases as
1/sqrt(Ne), the Monte Carlo rate, on the Ishigami function (a = 7, b = 0.1),
whose Sobol indices are known analytically.

The estimator is not copied: the function `saltelli_sobol_frameq` and the
Ishigami definitions are read from tests/sobol_saltelli_verification.py, so the
code checked here is exactly the code verified there.

Pre-registered criterion (fixed on 5 Dec 2026, before the first run):
  Ne = 256, 512, 1024, 2048, 4096; 200 independent replications per Ne;
  RMSE of the first-order (S) and total-order (T) indices over the 3 inputs;
  slope of log(RMSE) against log(Ne), fitted by least squares;
  95% bootstrap confidence interval of the slope (2000 resamples of the
  replications). PASS for S and for T if
    (a) the interval contains -0.5, and
    (b) the point estimate lies in [-0.65, -0.35].

Usage:  python tests/sobol_saltelli_convergence.py
Requires: Python >= 3.8, NumPy. Runtime: about a minute.
"""
import ast
import os
import sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "sobol_saltelli_verification.py")

# ── take the estimator and the analytical values from the verified script ──
tree = ast.parse(open(SRC, encoding="utf-8").read())
wanted_funcs = {"ishigami", "saltelli_sobol_frameq"}
nodes = []
for node in tree.body:
    if isinstance(node, ast.FunctionDef) and node.name in wanted_funcs:
        nodes.append(node)
    elif isinstance(node, ast.Assign) and all(isinstance(t, ast.Name) for t in node.targets):
        names = {t.id for t in node.targets}
        if names & {"A", "B", "Vy", "V1", "V2", "V3", "V13", "S1_analytical", "S2_analytical",
                    "S3_analytical", "T1_analytical", "T2_analytical", "T3_analytical"}:
            nodes.append(node)
ns = {"np": np}
exec(compile(ast.Module(body=nodes, type_ignores=[]), SRC, "exec"), ns)
missing = [n for n in ["ishigami", "saltelli_sobol_frameq", "S1_analytical", "S2_analytical",
                       "S3_analytical", "T1_analytical", "T2_analytical", "T3_analytical"] if n not in ns]
if missing:
    print("FAIL: not found in sobol_saltelli_verification.py:", ", ".join(missing))
    sys.exit(1)
estimator, func = ns["saltelli_sobol_frameq"], ns["ishigami"]
S_ana = np.array([ns["S1_analytical"], ns["S2_analytical"], ns["S3_analytical"]])
T_ana = np.array([ns["T1_analytical"], ns["T2_analytical"], ns["T3_analytical"]])

NE = [256, 512, 1024, 2048, 4096]
REPS = 200
BOOT = 2000
rng = np.random.default_rng(seed=20261205)

print("Sobol-Saltelli estimator: convergence rate on the Ishigami function")
print(f"  {REPS} replications per Ne; analytical S = {np.round(S_ana, 4)}, T = {np.round(T_ana, 4)}")
print(f"  {'Ne':>6}  {'RMSE_S':>9}  {'RMSE_T':>9}")
sq_S = np.zeros((len(NE), REPS))   # mean squared error over the 3 inputs, per replication
sq_T = np.zeros((len(NE), REPS))
for a, Ne in enumerate(NE):
    for r in range(REPS):
        S, T, _ = estimator(func, 3, Ne, rng)
        sq_S[a, r] = np.mean((S - S_ana) ** 2)
        sq_T[a, r] = np.mean((T - T_ana) ** 2)
    print(f"  {Ne:>6}  {np.sqrt(sq_S[a].mean()):>9.5f}  {np.sqrt(sq_T[a].mean()):>9.5f}")

x = np.log(np.array(NE, dtype=float))
def slope(sq):                      # least-squares slope of log RMSE vs log Ne
    y = np.log(np.sqrt(sq.mean(axis=1)))
    return np.polyfit(x, y, 1)[0]

fails = 0
boot_rng = np.random.default_rng(seed=7)
for name, sq in (("S (first-order)", sq_S), ("T (total-order)", sq_T)):
    est = slope(sq)
    boots = np.empty(BOOT)
    for b in range(BOOT):
        idx = boot_rng.integers(0, REPS, size=(len(NE), REPS))
        boots[b] = slope(np.take_along_axis(sq, idx, axis=1))
    lo, hi = np.percentile(boots, [2.5, 97.5])
    ok_a = lo <= -0.5 <= hi
    ok_b = -0.65 <= est <= -0.35
    ok = ok_a and ok_b
    fails += 0 if ok else 1
    print(f"{'PASS' if ok else 'FAIL'}  slope {name}: {est:+.3f}  95% CI [{lo:+.3f}, {hi:+.3f}]  "
          f"(expected -0.5: CI contains it {'yes' if ok_a else 'NO'}, estimate in [-0.65, -0.35] {'yes' if ok_b else 'NO'})")

r512 = np.sqrt(sq_S[NE.index(512)].mean()) / np.sqrt(sq_S[NE.index(2048)].mean())
print(f"  RMSE_S improvement factor Ne=512 -> 2048: {r512:.2f}x (expected sqrt(4) = 2.00x)")
print("✓ ALL CHECKS PASSED — error decreases at the Monte Carlo rate" if fails == 0
      else f"✗ {fails} CHECK(S) FAILED")
sys.exit(0 if fails == 0 else 1)
