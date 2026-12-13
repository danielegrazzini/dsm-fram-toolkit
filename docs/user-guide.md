# User guide — a worked example on the UCAV case

This guide walks through the three simulators of `dsm-fram-toolkit` on the
UCAV benchmark case (Browning & Eppinger, 2002): first the published B-E
baseline, then the FRAM-extended analysis in FEBS, then the variability
analysis in FRAME-Q. It explains **how** to run each analysis and **where** to
read each result; it does not report the results of the FEBS or FRAME-Q
analyses of the UCAV case, which belong to the studies that use the toolkit.

The guide refers to B-E Simulator v7.2.1, FEBS Simulator v6.0.2 and FRAME-Q
(S29). Button labels are quoted as they appear on screen; a few labels of the
B-E Simulator are in Italian.

---

## 0. Before you start

- **No installation.** Each simulator is a single HTML file in `simulators/`.
  Download the repository (or a release from Zenodo) and open the file in a
  recent browser (Chrome, Edge, Firefox or Safari). Everything runs locally;
  no data leaves your computer.
- **Data files** are in `data/`. All of them, except the record file
  `UCAV_tensor_B_v1.json`, use the shared JSON format described in
  [`json-format.md`](json-format.md) and open in every simulator through its
  *Import Toolkit* button.
- **Check a file before importing it** (optional):
  `node tests/validate_json.js my_file.json`.
- **Monte Carlo results vary slightly from run to run**, because the browser
  simulators draw new random numbers each time. Reproducible runs with a fixed
  seed are available through the engine modules (see *Using the Engines from
  Code* in the README).

| File in `data/` | What it contains | Typical use |
|---|---|---|
| `UCAV_source_verified_S12.json` | The UCAV activities and the published B-E rework probabilities and impacts, verified cell by cell against the source | Reference data of the case |
| `UCAV_FEBS_full_v1.json` | The same activities and dependencies with the reviewed six-aspect coupling tensor (v1), rescaled to the published probabilities | FEBS and FRAME-Q analyses |
| `UCAV_FEBS_reduction_test2.json` | A degenerate tensor (uniform vectors equal to the B-E probabilities) | Checking the FEBS → B-E reduction |
| `UCAV_tensor_B_v1.json` | Record of how the tensor was built: elicited profile, unit direction, scale factor, rescaled vector and rationale for each of the 52 interfaces | Documentation; not a simulator input |

---

## 1. B-E Simulator — replicating the published baseline

**Goal:** reproduce the published results for the UCAV baseline architecture
(Browning & Eppinger, 2002, Table V, architecture 1).

1. Open `simulators/DSM_B-E_Simulator_v7.2.1.html`. The **⌨ INPUT** tab is
   open.
2. Press **UCAV 2002**. The 14 activities and the binary, probability and
   impact matrices of the case are loaded (sections *Activities*,
   *DSM Binaria*, *Probability DSM*, *Impact DSM*).
3. In *Parameters*, set **Max run r** to `5000` and keep **ρ corr C-S** at
   `0.9`.
4. Tick both B&E-fidelity options (they are off by default):
   - **comonotone sampling** — one quantile per run shared by all activities;
   - **full-radius 2nd-order** — second-order rework over all later
     activities (B&E 2002, p. 430).
5. Press **▶ RUN SIMULAZIONE**. When the run ends, the **📊 OUTPUT** tab opens.
6. In **Overview** read **E[C]**, **σ_C**, **E[S]** and **σ_S**. They should
   be close to the published values: E[C] ≈ 637, σ_C ≈ 63, E[S] ≈ 138,
   σ_S ≈ 14 (the tolerances used by the automated test are ±6.5, ±5, ±2 and
   ±1.5).
7. The other output tabs show the distributions (**Schedule PDF**,
   **Cost PDF**), their joint view (**Joint C-S**), the activities that drive
   the result (**Criticality**), one simulated run as a Gantt chart
   (**Single Run**) and the comparison of saved architectures
   (**Arch. Compare**).

The same replication runs automatically on every change to the repository:
`node tests/be_published_replication.js`.

---

## 2. From B-E to FEBS — moving a project between simulators

Any project can be passed from one simulator to another as a Toolkit JSON file.

1. In the B-E Simulator press **↓ Toolkit JSON (data only)**. The file contains
   the activities, the dependencies, the impacts, the full B-E matrices and a
   **neutral** coupling vector (0.5 on all six aspects) for every dependency.
2. In the FEBS Simulator press **↑ Import Toolkit** and choose that file.

The neutral vectors are only a starting point: in FEBS each dependency needs
its six-aspect vector, elicited for example with the FRAME-6 protocol. For the
UCAV case an elicited and reviewed tensor already exists, so the next section
imports `UCAV_FEBS_full_v1.json` directly.

---

## 3. FEBS Simulator — the FRAM-extended analysis

FEBS replaces the single rework probability of each dependency with a
six-aspect coupling vector [I, O, P, R, C, T]; the pipeline turns the vectors
into rework probabilities (weighted norm → dormancy threshold θ → resonance
exponent β → normalisation to Pbase) and then runs the B-E process model.

1. Open `simulators/FEBS_Simulator_v6.0.2.html`.
2. Press **↑ Import Toolkit** and choose `data/UCAV_FEBS_full_v1.json`.
3. Go through the six steps of the wizard at the top. Each step is checked
   with its own button before the next one unlocks:

   | Step | What to check | Button |
   |---|---|---|
   | 1 · Functions & DSM | 14 activities, 52 dependencies | **▶ VALIDATE FUNCTIONS & DSM**, then **Next ›** |
   | 2 · B-E Parameters | duration and cost triples, learning curve | **▶ VALIDATE PARAMETERS** |
   | 3 · Tensor M & Impact | the six-aspect vector and the impact of each dependency | **▶ VALIDATE TENSOR** |
   | 4 · FEBS Parameters | p, β, Pbase, ρ, number of runs, aspect weights | **▶ CONFIRM PARAMETERS** |
   | 5 · Operational Data | rework frequencies: *Simulated (from Monte Carlo)* or *Empirical (field data)* | **Confirm & Continue ›** |
   | 6 · Results | — | **▶ RUN FEBS** |

4. **Choosing the FEBS parameters (step 4).** The defaults are p = 75,
   β = 1.5, Pbase = 0.3, ρ = 0.9, 1000 runs and uniform weights 1/6. They are
   modelling choices, not neutral settings: p decides which couplings are
   treated as dormant, β how strongly the stronger couplings are amplified,
   Pbase the largest rework probability, and the weights the relative
   importance of the six aspects. A study should state the configuration it
   uses and why.
5. **Reading the results (step 6).** The strip at the top gives E[S], σ_S,
   E[C], σ_C, the skewness, the number of runs, the threshold **θ**, the number
   of **active pairs** and the number of activities with **IRR > 0**. The tabs
   below show:
   - **IRR** — the Interface Resonance Risk index of each activity, with the
     export buttons (in v6.0.2 the panel title still reads "Functional
     Resonance Risk Index": it is the same index, and the label will be aligned
     in the next version of the simulator);
   - **Schedule** and **Cost** — the distributions of duration and cost;
   - **Sensitivity** — after **▶▶ Sensitivity 9 scenarios**, the results for
     p ∈ {50, 75, 90} combined with β ∈ {1.2, 1.5, 2.0}, each scenario with half
     the number of runs of the main analysis;
   - **Pipeline** — the stages of the pipeline and a table of every coupling,
     ranked by norm, with its status (active or dormant), S and P: useful to see
     why a coupling is active or dormant.
6. **Saving the analysis.** **↓ Export IRR + Toolkit JSON** saves the data, the
   IRR results and the run statistics in one file.

### Checking the FEBS → B-E reduction

FEBS reduces exactly to B-E when every coupling vector is uniform and equal to
the B-E probability, β = 1, p = 1 and Pbase = max(DSM1). To see it in the
browser:

1. Import `data/UCAV_FEBS_reduction_test2.json`.
2. In step 4 set p = 1, β = 1, Pbase = 0.5, uniform weights.
3. In the **Pipeline** tab the probability P of each coupling equals the
   published B-E probability of the same dependency.

The formal proof is in `data/PROOF_FEBS_extends_Browning-Eppinger.md`; the
numerical check runs automatically: `node tests/febs_be_reduction_equivalence.js`.

---

## 4. FRAME-Q Simulator — variability propagation and sensitivity

FRAME-Q propagates the variability of each activity through the coupling
network and decomposes the variance of the network resonance R_net with
Saltelli–Sobol indices (first order S_i, total order T_i).

1. Open `simulators/FRAMEQ_Simulator.html`.
2. Load the case in one of two ways:
   - **↧ Load UCAV (B&E 2002)** loads the UCAV activities with the coupling
     profiles as first elicited in Session 11 (field `profile_S11` of
     `UCAV_tensor_B_v1.json`), before review and rescaling;
   - **↑ Import Toolkit** with `data/UCAV_FEBS_full_v1.json` loads the
     reviewed v1 tensor used by FEBS.

   The two tensors are different: state which one an analysis uses.
3. **Step 1 — Activity Definition:** check the activities and press
   **▶ COMPUTE BASE PARAMETERS**, then **Next ›**.
4. **Step 2 — Tensor M (DSM FRAME-6):** select a cell of the matrix to see or
   edit its six-aspect vector (**Apply** to save it, **Reset 0.5** for the
   neutral vector); then **▶ COMPUTE COUPLINGS**.
5. **Step 3 — Epistemic Parameters & Nominal Calibration:** press
   **▶ COMPUTE NOMINAL RESONANCE**; the nominal results (propagation L3) appear
   below. Then **Next › Simulation**.
6. **Step 4 — Sobol Simulation:**
   - choose the base sample size **Ne** (the menu shows the approximate time;
     512 is the default; larger Ne gives more precise indices);
   - set **ν**, the concentration of the Beta distributions (2–50, default 10);
   - choose how many parameters to show (**Top 20** by default);
   - press **▶ RUN SIMULATION** (**■ STOP** interrupts it).
7. **Reading the results:** the strip gives **E[R_net]**, **Var(Y)**, the
   number of model evaluations, the most influential parameter and the run
   time. The tabs show:
   - **Overview** — summary of the run;
   - **Sobol Si / Ti** — first-order and total-order indices of each
     parameter, ranked. A parameter with S_i ≈ 0 but a large T_i acts only
     through interactions (a *silent multiplier*);
   - **Distribution R_net** — the distribution of the network resonance.
8. **↓ Export JSON** saves the results; **↓ Toolkit JSON** saves the data in
   the shared format.

The estimator is verified against the Ishigami function, whose indices are
known analytically: `python tests/sobol_saltelli_verification.py` and
`python tests/sobol_saltelli_convergence.py`.

---

## 5. Making an analysis reproducible

- **Record the simulator file and its fingerprint.** The README lists the
  SHA-256 of the verified simulator files (*Verified simulator versions*);
  cite the release you used through its Zenodo DOI.
- **Keep the exported JSON** of every analysis: it holds the input data, the
  parameters and the results.
- **For exactly repeatable runs** use the engine modules with a seeded
  generator (`engine/be_engine.js`, `engine/febs_engine.js`); they compute
  exactly what the simulators compute.

## 6. Troubleshooting

| What you see | Why | What to do |
|---|---|---|
| A file is rejected on import | Its `_schema` is not `dsm-fram-toolkit-v1` | Check it with `node tests/validate_json.js`; `UCAV_tensor_B_v1.json` is a record file, not an input |
| In B-E, all rework probabilities are 0.3 after an import | The file has no `be_matrices` block (for example, it was exported by FEBS or FRAME-Q); B-E says so in its status bar | Enter the probabilities in *Probability DSM*, or import a file exported by B-E |
| A warning about the pair (5,8) of `UCAV_source_verified_S12.json` | The source figure has an empty impact cell for that dependency; on import it gets the default 0.5 | Expected: the file transcribes the source as it is |
| Results differ slightly between two runs | Monte Carlo sampling | Increase the number of runs, or use the engine modules with a fixed seed |

To report a problem or ask a question, see [`CONTRIBUTING.md`](../CONTRIBUTING.md).
