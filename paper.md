---
title: 'dsm-fram-toolkit: A browser-based simulator suite for DSM–FRAM integration and functional resonance risk analysis'
tags:
  - Design Structure Matrix
  - Functional Resonance Analysis Method
  - sensitivity analysis
  - sociotechnical systems
  - process simulation
  - safety engineering
authors:
  - name: Daniele Grazzini
    orcid: 0009-0001-4800-6191
    affiliation: 1
affiliations:
  - name: Independent Researcher, Rome, Italy
    index: 1
date: 2026-06-01
bibliography: paper.bib
---

# Summary

`dsm-fram-toolkit` is a suite of three browser-based simulators that make a quantitative integration between the Design Structure Matrix (DSM) and the Functional Resonance Analysis Method (FRAM) usable without programming. Each simulator is a single self-contained HTML file: it needs no installation and runs in any modern browser.

The **Browning-Eppinger (B-E) Simulator** implements the stochastic process model of @browning2002 in full, with Latin Hypercube Sampling, first- and second-order rework and the ten schedule and cost risk metrics of the original paper. The **FEBS Simulator** (FRAM-Extended Browning-Eppinger Simulation) replaces each scalar rework probability with a six-component coupling vector aligned with the FRAM aspects (Input, Output, Precondition, Resource, Control, Time) and ranks activities by the Functional Resonance Risk Index (IRR) [@grazzini2026febs]. The **FRAME-Q Simulator** (Functional Resonance Analysis Method Extended and Quantified) propagates activity variability through the coupling network and decomposes its variance with Sobol' indices [@sobol2001] estimated as in @saltelli2002.

The three simulators share one JSON format, so a single elicitation session with the FRAME-6 procedure [@grazzini2026febs] feeds all three analyses. The B-E and FEBS computation engines are also available as dependency-free modules, and a verification suite runs automatically on every change.

# Statement of need

DSM and FRAM address the same problem — how disturbances propagate through networks of interdependent activities — from two traditions. DSM offers a quantitative, matrix-based representation of process dependencies with established algorithms for sequencing, clustering and stochastic simulation of cost and schedule risk [@eppinger2012]. FRAM offers a function-based account of how everyday performance variability couples and amplifies in sociotechnical systems through six aspects of each function [@hollnagel2012].

The toolkit grows out of a line of work that applied DSM to industrial processes [@grazzini2024; @grazzini2025] and proposed a bidirectional translation between DSM and FRAM, with coupling vectors, dormancy thresholds and superlinear amplification as directions for a quantitative extension [@grazzini2025thesis]; FEBS formalises those directions [@grazzini2026febs] and the toolkit implements them. It addresses a specific gap: DSM simulation tools represent each dependency by one number, while FRAM tools — increasingly quantitative [@hill2024] — are not connected to the stochastic process models used to estimate cost and schedule risk. The three simulators form a hierarchy, B-E $\subset$ FEBS $\subset$ FRAME-Q, in which each level adds analytical capability and FEBS reduces exactly to B-E when the coupling vectors are uniform.

The target audience is researchers and practitioners in systems engineering, safety science, resilience engineering and process design who need to (1) rank activities by functional resonance risk, (2) identify parameters that govern risk through interactions rather than direct effects (the "silent multiplier" phenomenon), and (3) test hypotheses that relate DSM and FRAM models of the same process.

# State of the field

For DSM, the MIT Process DSM spreadsheets implement the B-E simulation model [@eppinger2012]. The Cambridge Advanced Modeller is a free research platform with DSM, process-simulation and change-propagation toolboxes [@wynn2010cam], and Lattix applies DSMs to software architecture [@sangal2005]. All of them represent a dependency by a scalar or by a set of independent attributes; none links a dependency to the FRAM aspects through which it acts.

For FRAM, the FRAM Model Visualiser with its Interpreter (FMV/FMI) is open-source software that attaches user-defined metadata to functions, so that the propagation of variability through a model instance can be modelled quantitatively [@hill2024]. @patriarca2017 introduced a Monte Carlo evolution of FRAM, and @falegnami2020 mapped FRAM instantiations onto multilayer networks to prioritise functions with centrality measures. @falegnami2027 discuss how couplings remain under-specified in FRAM models.

`dsm-fram-toolkit` sits between the two traditions. It keeps the B-E semantics of a dependency (propagation of rework in a process), specifies through which FRAM aspects the dependency acts and how strongly, and provides what neither tradition offers in one place: stochastic cost and schedule simulation on FRAM-specified couplings, a resonance risk index per activity, and global sensitivity analysis of the coupling parameters.

# Software design

**Single-file simulators and reusable engines.** The simulators are single HTML files with embedded JavaScript and CSS, because their users include domain experts in elicitation sessions and educators without IT support: a file that opens in a browser, offline, removes every installation barrier. The cost is that code inside an HTML page is hard to reuse and to test. The B-E and FEBS engines are therefore also provided as standalone modules (`engine/`), and equivalence tests run the module and the code extracted verbatim from the HTML file on the same seeded random sequence, requiring identical results to the last bit. The simulators stay self-contained, and the code that produced published results is the code under test.

**Versioned, fingerprinted simulator files.** Published results were produced with specific simulator files, whose SHA-256 fingerprints are listed in the README. A released file is never modified in place: any change, even to a label, goes into a new file with a new version number, so that every result can be traced to the exact code that produced it.

**One data format.** A shared JSON format, specified in `docs/json-format.md` and checked by a validator, carries activities, dependencies, coupling vectors and impacts between the three simulators.

**B-E Simulator.** Activity durations and costs are sampled from triangular distributions by Latin Hypercube Sampling, with a Gaussian copula for cost-duration correlation; rework propagates at first and second order, with the B&E-fidelity options needed to replicate the published results. The simulator reports the ten metrics of @browning2002, interface criticality and a comparison of process architectures.

**FEBS Simulator.** Each dependency carries a vector $C_{ij} = [c_I, c_O, c_P, c_R, c_C, c_T]$, aggregated by a weighted Euclidean norm. Couplings below a dormancy threshold $\theta$, set at the $p$-th percentile of the norms, are inactive; active ones are amplified by an exponent $\beta$ and normalised to rework probabilities with maximum $P_{base}$, which then drive the B-E process model [@grazzini2026febs]. In FRAM a coupling links the Output of an upstream function to one of five aspects of the downstream function. FRAME-6 rates those five landing channels (I, P, R, C, T) and adds a sixth component, $c_O$, which rates how strongly a variation in the upstream output alters the downstream function's operating conditions: $c_O$ characterises the intensity of the transmitted variability, not a landing aspect. Making explicit what each component measures responds to the coupling under-specification discussed by @falegnami2027. The Functional Resonance Risk Index generalises the interface criticality of @browning2002: for each activity it sums the intensities of its active couplings, each weighted by its impact, scales the sum by the activity's improvement curve and most-likely duration, and multiplies it by a dynamic factor $(1 + freq_i/r)$, where $freq_i/r$ is the rework frequency observed in the Monte Carlo runs.

**FRAME-Q Simulator.** A three-level model (direct, two-step and network-level) propagates activity variability $\sigma_i$ through the coupling vectors and aggregates it into a network resonance index $R_{net}$. Global sensitivity analysis uses the estimator of @saltelli2002 — two independent sample matrices $A$ and $B$ and, for each parameter $j$, the matrix $A_B^{(j)}$ in which column $j$ of $A$ is taken from $B$ — to compute first-order ($S_i$) and total-order ($T_i$) indices for every coupling component and activity variability parameter.

**FRAME-6 elicitation.** The coupling vectors are elicited with the FRAME-6 procedure [@grazzini2026febs]: for each dependency, domain experts answer six operational questions, one per FRAM aspect, on a five-level scale {0, 0.25, 0.5, 0.75, 1}, plus a seventh question for the impact. Answers from several experts are aggregated by weighted geometric mean. The shared JSON format records the elicited vectors, so that one session feeds all three simulators.

**Verification.** A suite of verification scripts runs on every change through continuous integration. It replicates the published UCAV results of @browning2002 within pre-registered tolerances, proves the engine modules identical to the simulators, demonstrates the FEBS→B-E reduction to machine precision, tests mathematical properties of the FEBS pipeline and of the IRR on constructed models, checks the data files against the JSON format, and benchmarks the FRAME-Q estimator against the analytical Sobol' indices of the Ishigami function [@ishigami1990], including its convergence rate.

# Research impact statement

The FEBS Simulator was used to develop and demonstrate the FEBS model presented at the 28th International DSM Conference [@grazzini2026febs], on a synthetic airport-turnaround case. The B-E and FEBS Simulators are the computational basis of a study in preparation [@grazzini2026red] that applies FEBS and B-E to the UCAV preliminary-design process of @browning1998. Every release is archived on Zenodo with a DOI, and the verification suite — which replicates the published results of @browning2002 and demonstrates the FEBS→B-E reduction — runs on every change, so that analyses made with the toolkit can be reproduced and cited at the exact version used.

# AI usage disclosure

Claude (Anthropic), accessed through claude.ai, was the only generative AI tool used. During the development of the simulators (May–July 2026) the author used the Claude models available on the platform at the time; the specific model version selected in each session was not recorded. These sessions assisted with code generation for parts of the JavaScript simulation engines and user interfaces and with the scaffolding of the Python verification script. Between October and December 2026, Claude (sessions configured as Claude Opus 5.5) assisted with repository maintenance — the standalone engine modules, the equivalence, unit and convergence tests, the JSON validator, the continuous-integration workflow and the documentation — and with drafting and copy-editing this paper. All AI-assisted content was reviewed, modified and validated by the author, who made all design decisions: the FEBS coupling representation, the FRAME-6 procedure, the FRAME-Q propagation model, the IRR definition, the software architecture and the verification strategy. AI-assisted code is independently checked by the verification suite, which replicates published results, proves the engine modules identical to the simulators and tests mathematical properties of the models. The author takes full responsibility for the accuracy, originality and correctness of all materials.

# Acknowledgements

The author thanks T.R. Browning (Texas Christian University) and P. Pourghadiri (Sharif University of Technology) for discussions on the FEBS model. The B-E Simulator builds on the process simulation model introduced by T.R. Browning and S.D. Eppinger in their 2002 paper, and the UCAV case study data originally published in T.R. Browning's 1998 doctoral dissertation at MIT.

# References
