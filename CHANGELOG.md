# Changelog

All notable changes to `dsm-fram-toolkit` are documented here.
Entries are ordered newest first.

---

## [Unreleased]
### Added
- `docs/user-guide.md`: user guide with a worked example on the UCAV case — replicating the published B-E
  baseline, moving a project between simulators, the FEBS wizard step by step and where each result is
  read, the FEBS → B-E reduction check, FRAME-Q and its Sobol analysis, reproducibility, troubleshooting.
  It explains how to run the analyses and does not report FEBS or FRAME-Q results for the UCAV case.
- `tests/febs_pipeline_unit.js`: 27 unit tests of mathematical properties of the FEBS pipeline (weighted
  norm, dormancy threshold including exact ties, resonance exponent, normalisation), of the single run and
  of the IRR index, on small models built for the purpose — no case-study data.
- `tests/sobol_saltelli_convergence.py`: checks with 200 replications per sample size (Ne = 256…4096) that
  the error of the FRAME-Q Sobol-Saltelli estimator decreases at the Monte Carlo rate 1/sqrt(Ne); the
  criterion was fixed before the first run. It uses the estimator of `sobol_saltelli_verification.py`
  directly, without copying it. Both tests run in CI.
- `engine/febs_engine.js`: the FEBS computation engine (FEBS pipeline — weighted norm, dormancy threshold,
  resonance exponent, probabilities —, work policy, single run with second-order propagation, IRR index,
  Monte Carlo loop of runSim, JSON import) as a standalone module; it reuses the distribution helpers of
  `engine/be_engine.js`, byte-identical in the two simulators.
- `tests/febs_engine_equivalence.js`: checks that the module computes exactly what the FEBS Simulator
  computes — helpers, JSON import, the FEBS pipeline on 252 settings, single runs, IRR and whole campaigns
  give identical results with the same seed — plus a negative control; it prints no study result. Runs in CI.
- `engine/be_engine.js`: the B-E computation engine (math core and Monte Carlo sampling loop of the B-E
  Simulator) as a standalone module for Node.js and the browser, with the random generator and the
  rework-radius switch as parameters, and a seeded generator for reproducible runs.
- `tests/be_engine_equivalence.js`: checks that the module computes exactly what the simulator computes —
  helpers, Latin hypercube sampling, single runs and whole campaigns in every sampling mode give
  identical results with the same seed — plus a negative control; runs in CI.
### Changed
- `paper.md`, `paper.bib`: paper revised for JOSS — new *State of the field* (quantitative FRAM tools, coupling
  under-specification, DSM tools), *Software design* with its trade-offs (single-file simulators and engine modules
  with bit-exact equivalence tests, versioned fingerprinted files, one JSON format), role of each coupling
  component, FRAME-6 elicitation, verification suite as it stands, *Research impact statement* and *AI usage
  disclosure* rewritten; added references (DSM 2025, Hill & Slater 2024, Falegnami et al. 2027, Wynn et al. 2010,
  Sangal et al. 2005, manuscript in preparation), removed the FRAME-Q working paper.
- The IRR is called *Functional Resonance Risk Index* everywhere — the name used by the FEBS Simulator and by
  the DSM 2026 paper — in `paper.md`, `README.md`, `docs/user-guide.md` and a comment of `engine/febs_engine.js`.
  The released simulator files are unchanged.
- README *Quick Start*: corrected the loading instructions (no simulator has a "Load Example" button; the
  FEBS example preloaded in the simulator is the airport case) and linked the user guide.
- README *Verification*: removed the FRAME-Q result on the UCAV case (A2 as silent multiplier), which
  belongs to a study in preparation and whose configuration was not stated; the silent-multiplier concept
  is illustrated with the analytical Ishigami example.
- `tests/febs_be_reduction_equivalence.js` now uses the two engine modules and the UCAV data in `data/`
  instead of extracting code and data from the HTML files.
- CI: GitHub Actions components updated to their Node.js 24 versions (`checkout`, `setup-node`,
  `setup-python`, `upload-artifact` v7) and the Node.js tests run on Node.js 24, replacing the deprecated
  Node.js 20.
- The FEBS Simulator file is unchanged (v6.0.2, same SHA-256).
- `tests/be_published_replication.js` now uses the engine module and reads the UCAV case from
  `data/UCAV_source_verified_S12.json` instead of extracting code and data from the HTML file.
- The B-E Simulator file is unchanged (v7.2.1, same SHA-256): it remains a single self-contained HTML file.
- `docs/json-format.md`: specification of the shared JSON format (`dsm-fram-toolkit-v1`) as implemented by
  the three simulators — fields, conventions, which simulator reads what, default values, worked example.
- `tests/validate_json.js`: dependency-free validator for the shared format, with a built-in self-test on
  broken examples; both run in the CI workflow.
- README: *Shared JSON Format* rewritten to match the files the simulators actually read and write, with a
  link to the specification; *Repository Structure* updated.
- Community guidelines: `CONTRIBUTING.md` (reporting problems, support, contributing, rules for
  versioning released simulator files, governance), `CODE_OF_CONDUCT.md` (Contributor Covenant),
  issue templates for bug reports, questions and feature requests.
- Zenodo archive of release v1.0.0: version DOI `10.5281/zenodo.23841410`, concept DOI (all versions)
  `10.5281/zenodo.23841409`. DOI badge and full software citation in the README; concept DOI in `CITATION.cff`.

---

## [1.0.0] — 2026-10-31
First versioned release of the toolkit, archived on Zenodo with a DOI.
Contents: B-E Simulator v7.2.1, FEBS Simulator v6.0.2 (unchanged; SHA-256 `9932c988401e92b9`, the file
used for the results of the extension study), FRAME-Q Simulator (S29), shared JSON data and verification suite.
### Added
- `ROADMAP.md`: public development roadmap up to the JOSS submission (January 2027).
- Continuous integration (`.github/workflows/tests.yml`): the four verification scripts run on every push
  and pull request; status badge in the README.
### Changed
- `tests/sobol_saltelli_verification.py` exits with a non-zero status when a check fails.
- README: replaced the placeholder JOSS badge with the test-status badge.
- README: *Related Publications* completed and corrected (titles, authors, DOIs of the DSM 2024/2025/2026
  papers, the author's theses); *Citation* now points to the archived release instead of a placeholder
  JOSS DOI.
- `paper.bib`: updated title of the FRAME-Q working paper.
- `CITATION.cff`: version 1.0.0, release date 2026-10-31.
- README and CI: NumPy is the only Python dependency of the verification suite (SciPy removed from the requirements).
### Fixed
- `tests/be_published_replication.js` and `tests/febs_be_reduction_equivalence.js` now default to the
  current simulator files (`DSM_B-E_Simulator_v7.2.1.html`, `FEBS_Simulator_v6.0.2.html`), so the commands
  in the README run as written.
- `paper.bib`: corrected DOIs (Browning & Eppinger 2002; Falegnami et al. 2020; Patriarca et al. 2017),
  co-author names, page range and DOI of the DSM 2024 paper, title and DOI of the DSM 2026 paper; removed an unused entry;
  added the author's theses (Zenodo DOIs); updated the author list of the FRAME-Q working paper.
- `CITATION.cff`: now valid against the CFF 1.2.0 schema; removed the placeholder preferred citation.
- `paper.md`: corrected a collaborator affiliation in the acknowledgements.

---

## [B-E Simulator v7.2.1] — 2026-07-19
### Added
- Project export now records the fidelity toggle state (`useComono`, `useFullRadius`),
  making result exports self-contained (issue #4).
### Changed
- Export button labels clarified: **"Export JSON (results)"** vs **"Toolkit JSON (data only)"**,
  resolving the ambiguity surfaced by the dual-channel verification campaign (S13).
### Verified
- Math core byte-identical to v7.2; `be_published_replication.js` re-passed (8/8).

## [FEBS Simulator v6.0.2] — 2026-07-19
### Fixed
- Root cause of the `0.1667` weight convention (dual-channel finding, S13): the UI weight
  fields **defaulted** to `0.1667`. Defaults corrected to `0.166667`, `step="any"` (issue #5).
### Added
- **"UNIFORM 1/6"** preset button in the weights panel (issue #5).
- Self-contained results export (issue #4): `sim_stats` now includes `sigma_S`, `sigma_C`,
  `P_S`, `P_C`, the full parameter set (`p`, `beta`, `Pbase`, `rho`, `rmax`, `weights`),
  `theta`, and the active-pair count.
### Verified
- Math core byte-identical to v6; `febs_be_reduction_equivalence.js` re-passed (4/4).

---

## [FEBS Simulator v6.0.1] — 2026-07-18
### Fixed
- Wizard dead-end after Toolkit JSON import (issue FEBS #3): the pane-4 Next button
  navigated to pane 6, skipping pane 5 (operational freq) whose `confirmFreq()` is the
  only unlocker of step 6. Now pane 4 → pane 5; `confirmFreq()` proceeds to pane 6.
  Button label corrected ("Next ›").
- `nav()` on a locked step now shows a status-bar warning instead of returning silently.
### Verified
- Math core byte-identical to v6; `febs_be_reduction_equivalence.js` re-passed (strong
  equivalence 4/4).

## [B-E Simulator v7.2] — 2026-07-18
### Added
- B&E-fidelity toggles in the parameters panel (default OFF = v7.1 behaviour):
  - **Comonotone sampling** — one quantile per run, common to all activities. Identified in
    Test 1 (S12) as the sampling scheme implied by the published no-iteration reference
    (σ_C = 55 equals the *sum* of the activity σᵢ = 53.9, unreachable under independent
    sampling, which yields ≈ 27). With this mode the no-iteration reference replicates
    615/55/133/13 and the full model passes 4/4 pre-registered replication criteria.
  - **Full-radius second-order rework** — k = j+1…n including the triggering cycle, per
    B&E 2002 p. 430 ("j, j+1, …, n"), replacing the limited-radius (1998 thesis) variant.
### Notes
- Alignment freeze (PREREG_U4, Amendment 1): no further tuning toward the published values.

## [B-E Simulator v7.1] — 2026-07-18
### Fixed
- UCAV dataset: corrected two cell transpositions vs the source figures (B&E 2002, Figs. 3–4,
  p. 431), in both the probability and impact planes:
  - prob/imp (2,8) → (2,9)
  - prob/imp (8,11) → (8,12)

  Evidence: programmatic grid detection on the rasterised source figures (S12) plus independent
  corroboration from the interface tables of Browning (1998) (A511 ← A533 "Recommended Config.
  Changes"; A532 ← A5344 "Materials, Sizing & Deformations"). Canonical dataset:
  `data/UCAV_source_verified_S12.json`. Table I values confirmed 98/98; the (5,8) anomaly
  (nonzero probability, zero impact) is a property of the source and is preserved.

## [data/] — 2026-07-18
### Added
- `UCAV_source_verified_S12.json` — UCAV dataset verified cell-by-cell against B&E 2002, with
  per-block provenance (figure, page, extraction method) and held-out published values.
- `UCAV_tensor_B_v1.json` — 6D coupling tensor, 52 pairs, reviewed with documented rationales
  anchored to Browning (1998), under the norm-reproduces-probability constraint (protocol U3-B).
- `UCAV_FEBS_full_v1.json`, `UCAV_FEBS_reduction_test2.json` — Toolkit JSON configurations for
  FEBS (FRAM-native tensor and B-E-reduction respectively).

## [tests/] — 2026-07-18
### Added
- `be_published_replication.js` — headless replication of the published B&E (2002) UCAV
  results (Table V, arch. 1) at pre-registered tolerances, including the no-iteration
  comonotone-signature reference. 8 assertions.
- `febs_be_reduction_equivalence.js` — numerical demonstration of the FEBS→B-E reduction:
  exact P = DSM1 mapping (machine precision) + strong statistical equivalence of the twin
  Monte Carlo engines (4 assertions on pooled deltas).

---

## [FRAME-Q Simulator — S29] — 2026-07-17
**Elicited sigma.** `sigma_i` is now a first-class input, read from the activity
definition when present. The Browning-Eppinger duration-derived proxy remains as
the fallback.

### Why
FRAME-Q defines `sigma_i` as the intrinsic performance variability of a function,
elicited through the FRAME-6 protocol against a variability taxonomy. The engine,
inherited from the B-E toolkit, instead computed it as the relative spread of the
duration triple:

```
sigma_i = (WCV_i - BCV_i) / (6 * MLV_i)
```

That identity — *variability is schedule dispersion* — is sound in B-E, whose object
is schedule and cost risk, and it was the sensible default while the reference
dataset (UCAV) carried B-E durations and no elicited judgement. It does not hold in
FRAME-Q, where a function's variability is not a property of how long it takes, and
it breaks down entirely on models whose functions are not scheduled activities: a
latent organisational function has real variability and no duration at all.

The practical consequence was worse than a wrong number. Activities carrying an
elicited `sigma` and no duration triple imported **without any error**: every
activity silently fell back to the default durations `2/3/5`, from which the engine
derived a constant `sigma = 0.1667` for all of them. The elicited judgements were
discarded in silence and the run looked entirely plausible.

### Changed
All changes are additive; the duration-derived path is untouched.

- **`calcStep1`** — `sigma_i` = elicited value when present, otherwise derived from
  the duration spread.
- **`calcStep1`** — duration triples are now optional per activity: each activity
  needs *either* an elicited `sigma` *or* a complete BCV/MLV/WCV triple. An activity
  with neither is rejected with an explicit message.
- **`calcStep1`** — bounds check tightened from `sigma < 1` to `0 < sigma < 1`.
  `Beta(sigma*nu, (1-sigma)*nu)` is undefined at either bound; the previous check let
  `sigma = 0` through (reachable in duration mode when `BCV == WCV`) and produced
  `NaN` downstream.
- **`calcStep1`** — `R_net` weights: duration share when *all* activities carry
  durations, uniform `1/n` otherwise. `R_i` and its ranking never depend on these
  weights and are unaffected in every case.
- **Toolkit JSON import** — reads `activities[].sigma`; the legacy `2/3/5` duration
  fallback now applies only when no `sigma` is given. `nu` is read from the file when
  present, instead of being left to the UI default.
- **Toolkit JSON export** — emits `sigma` and `nu`; durations are emitted only when
  present.
- **UI** — new "σ elicited" column in the activity table, placeholder `derived`;
  Step 1 and Step 3 texts describe both modes.

### Compatibility
Backward compatible. Any dataset without a `sigma` field — including the bundled
UCAV case and any B-E import — behaves exactly as in S28.

Verified by `tests/frameq_sigma_regression.js` (18 assertions, no dependencies):
on UCAV, `sigma` and the `R_net` weights are identical to the S28 values to zero
difference, and `R_net = 1.040429` on 13 valid functions is reproduced exactly.
The same suite fails on S28 with exit code 1, as it must.

```
node tests/frameq_sigma_regression.js simulators/FRAMEQ_Simulator.html
```

### Note on R_net weighting
Weighting resonance by duration share is meaningful in B-E, where long activities
dominate schedule risk. In a model whose functions are not scheduled activities,
uniform weighting is the neutral choice rather than a fallback for missing data.
State the convention in use whenever `R_net` is reported.
