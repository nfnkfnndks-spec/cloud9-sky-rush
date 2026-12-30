# AI-Powered Engineering Workflow Story — Cloud9 Sky Rush

> **Targeting Bonus Award:** *Best AI-Powered Workflow Story ($1,000 USD)*  
> **Hackathon:** Devpost Cloud9 x JetBrains — Sky's The Limit

Most hackathon mini-games are tuned by hand after playing five test runs and hoping the difficulty curve feels fair. For **Cloud9 Sky Rush**, we used an **AI-assisted, deterministic test-and-simulation workflow** that treated arcade game design like a verifiable systems engineering problem—catching subtle physics drift bugs, diagnosing AI steering flaws, and mathematically calibrating scoring, ranks, and coaching archetypes across **1,000 full 60-second simulated matches (3,600,000 physics ticks)**.

---

## 1. Architecture Designed for AI Verification (Headless-First Decoupling)

Before drawing a single pixel, we separated the codebase into four strict layers with zero external runtime dependencies:

1. **Deterministic Simulation Core (`engine.js`)**: Pure JavaScript fixed-timestep (`FIXED_DT = 1/60s`) physics, seeded PRNG (`mulberry32`), collision/near-miss geometry, scoring economy, leaderboard persistence, and a parameterized 3-tier AI Pilot (`novice`, `intermediate`, `pro`). Zero `window` or DOM dependency.
2. **Deterministic Telemetry Analyzer (`ai_coach.js`)**: Pure-function match diagnostics computing 5 normalized esports axes (`Precision`, `Clutch Graze`, `Combo Flow`, `Overdrive IQ`, `Arena Control` via Shannon entropy over 4 arena quadrants), rank grading (`S+`–`C`), 4 signature Esports Archetypes, 3 data-cited coaching tips, and an offscreen `1200×630` PNG Recap Card renderer.
3. **Procedural Audio Engine (`audio.js`)**: Pure Web Audio API pentatonic synthesizer that gracefully degrades to a silent no-op in headless test runners.
4. **Presentation & Booth Layer (`game.js`, `index.html`, `styles.css`)**: High-DPI Canvas 2D vector art, particle/shockwave/shake FX pools, HUD, and Booth Attract Mode—all strictly downstream of `engine.js` events.

**Why this mattered for our AI workflow:** Because `engine.js` and `ai_coach.js` run headlessly in Node.js at **>2,000,000 physics ticks per second**, every AI-proposed gameplay change could be verified immediately by deterministic unit invariants (`node --test`) and 1,000-match Monte-Carlo runs (`node tools/balance_sim.mjs`) in under 2 seconds.

---

## 2. Three Real Bugs Caught & Fixed by Our AI-Driven Test + Simulation Loop

Rather than hand-waving "AI wrote the code," here are three concrete defects our automated test and Monte-Carlo loop uncovered and resolved before shipping:

### Defect #1: IEEE-754 Fixed-Timestep Clock Drift (`3,601` ticks instead of `3,600`)
- **Discovery:** Our determinism test asserted that a 60.0s match at `FIXED_DT = 1/60` terminates on tick `3600`. On the first run, it failed with `3601 !== 3600` because repeatedly adding `1/60` accumulated floating-point error to `59.99999999999985`.
- **Root-Cause Fix:** Introduced an integer `state.tick` counter in `engine.js` so fixed-step runs compute `state.tick * FIXED_DT` and snap within `1e-6`, guaranteeing exact `3,600`-tick / `60.000s` termination across every seed and platform.

### Defect #2: Over-Defensive Pro AI Inversion (`Intermediate 271k > Pro 260k`)
- **Discovery:** Our automated skill-separation invariant (`Pro > Intermediate > Novice`) failed on initial simulation: the Pro bot scored *lower* than Intermediate (`259,960` vs `271,227`).
- **Root-Cause Diagnosis:** Inspecting telemetry revealed the Pro bot's high hazard repulsion (`dangerWeight: 2.3`, reacting `0.42s` before laser fire) caused it to flee orbs prematurely, whereas Intermediate stayed inside the play pocket and collected higher combos and near-misses. Meanwhile, raw orb base points (`100`) pushed scores into inflated 6-digit territory (`260k+`).
- **Data-Driven Fix:** Re-tuned base pickup points (`35` Orb, `45+12i` Chain Node, `160` Chain Perfect, `65` Near-Miss, `110` Overdrive Clear) and refined the Pro AI to dodge crisply inside tight telegraph windows (`0.24s`), hunt Vortex Mines during Overdrive, and prioritize Precision Chains.

### Defect #3: AI Coach Archetype Saturation (`100%` collapsed onto one badge)
- **Discovery:** On the first 1,000-run Monte-Carlo pass, **100% of Intermediate (333/333) and Pro (333/333)** runs were classified as `Unstoppable Limit-Breaker`, because our hand-guessed score threshold (`46,000`) sat far below the empirical Intermediate/Pro distribution (`93k–117k`).
- **Data-Driven Calibration:** We calibrated Rank cutoffs (`C < 35k`, `B 35k–65k`, `A 65k–95k`, `S 95k–115k`, `S+ >= 115k`), Archetype decision boundaries, and the pre-seeded Booth Top-10 Leaderboard directly to the empirical 1,000-run percentiles.

---

## 3. Verified 1,000-Run Monte-Carlo Balance Results

Executed via `node tools/balance_sim.mjs --json` (`tools/balance_results.json`) running the exact production `engine.js` and `ai_coach.js` modules across **1,000 full 60-second matches** (**60,000 simulated seconds / 3,600,000 physics ticks**) in **1,638 ms** with **zero runtime anomalies**:

| Agent Tier | Runs | Min Score | Median Score | Mean Score | P90 Score | Max Score | Avg Hits | Avg Near-Miss | Peak Mult | Avg Overdrives | Chain % | Phase Share (P1 / P2 / P3 2X) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Novice** | 334 | 18,069 | **38,668** | 40,222 | 57,247 | 74,590 | 8.80 | 16.62 | 7.83x | 3.72 | 80.0% | 11.6% / 24.8% / **63.6%** |
| **Intermediate** | 333 | 56,598 | **93,814** | 93,029 | 104,110 | 120,812 | 4.01 | 17.69 | 8.00x | 6.05 | 92.4% | 9.7% / 20.9% / **69.3%** |
| **Pro** | 333 | 99,361 | **116,588** | 116,762 | 124,239 | 139,598 | 1.24 | 18.90 | 8.00x | 8.14 | 91.3% | 9.2% / 22.4% / **68.4%** |

### Empirical Rank & Archetype Distribution Across 1,000 Matches

| Cohort | Rank Distribution (`C / B / A / S / S+`) | Earned Esports Archetypes |
| :--- | :--- | :--- |
| **Novice (334)** | `126 C` · `200 B` · `8 A` · `0 S` · `0 S+` | `215 Precision Clutch` · `119 Sky Tactician` |
| **Intermediate (333)** | `0 C` · `6 B` · `179 A` · `146 S` · `2 S+` | `322 Overdrive Striker` · `6 Precision Clutch` · `4 Sky Tactician` · `1 Unstoppable Limit-Breaker` |
| **Pro (333)** | `0 C` · `0 B` · `0 A` · `140 S` · `193 S+` | `184 Unstoppable Limit-Breaker` (55.3%) · `149 Overdrive Striker` (44.7%) |

### Verified Fairness Invariants (`100% PASS`)
- `strictSkillOrdering: true` — Clean separation: Pro median (`116,588`) > Intermediate median (`93,814`) > Novice median (`38,668`), with Pro averaging `1.24` hits vs Novice `8.80` hits.
- `phase3EscalationActive: true` — The final 20 seconds (`Limit Break 2X`) reliably delivers `~64%–69%` of total match score, creating an authentic esports comeback climax at every skill tier.
- `zeroRuntimeAnomalies: true` — Zero `NaN`, `Infinity`, negative score, or physics instability across 3.6 million ticks.

---

## 4. Automated Test & Browser Verification Matrix

| Verification Gate | Command / Harness | Result |
| :--- | :--- | :--- |
| **Static Syntax Check** | `node --check` on all 6 `.js` / `.mjs` modules | **6 / 6 PASS** |
| **Unit & Physics Invariants** | `node --test tests/engine.test.mjs` | **9 / 9 PASS** (`~267ms`) |
| **Monte-Carlo Balance Sim** | `node tools/balance_sim.mjs --json` | **1,000 / 1,000 PASS** (`1.64s`) |
| **Headless Chrome Live Audit** | Real Chromium render over HTTP & `file://`, gameplay + AI Coach + Recap Card PNG generation | **0 Console Errors · 0 Page Errors** |

---

## 5. JetBrains IDE Workflow & Pre-Submission Checklist

This repository is structured for first-class **JetBrains IDE** workflows (**WebStorm** or **PyCharm Community / Professional**):

- **Zero-Config Run Configurations:**
  - Right-click `tests/engine.test.mjs` → **Run 'engine.test.mjs'** (native JetBrains Node.js test runner tree with inline pass/fail timings).
  - Right-click `tools/balance_sim.mjs` → **Run 'balance_sim.mjs'** to watch live 1,000-match Monte-Carlo balancing in the Run console.
  - Open `index.html` → click the JetBrains built-in **Browser Preview** toolbar icon to play and hot-test instantaneously.
  - Use **JetBrains AI Assistant / Junie** or built-in JavaScript Inspections on `engine.js` and `ai_coach.js` to audit invariants, refactor hazard patterns, and profile Canvas draw calls.

### Mandatory Human Pre-Submission Checklist (Per Official Cloud9 x JetBrains Rules)
Before clicking **Submit** on Devpost:
- [ ] Open this project folder in **JetBrains WebStorm** (or **PyCharm Community Edition**).
- [ ] Run `tests/engine.test.mjs` and `tools/balance_sim.mjs` inside the JetBrains IDE Run tool window and verify green output.
- [ ] Capture 1 clean screenshot of the project open in JetBrains IDE (showing `engine.js` + green test runner / Monte-Carlo table) to include in your Devpost gallery alongside `preview_1280x720.png`.
- [ ] Confirm GitHub Pages live URL loads cleanly and paste the ready-to-use copy from [`DEVPOST_SUBMISSION_COPY.md`](./DEVPOST_SUBMISSION_COPY.md).
