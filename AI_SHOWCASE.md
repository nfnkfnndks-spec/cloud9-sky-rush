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

## 5. Official JetBrains Junie CLI Workflow & Local-Model Verification

To satisfy and showcase real **JetBrains AI Coding Agent (Junie CLI)** engineering end-to-end — including **zero-cloud-cost local execution** — we configured and ran official **JetBrains Junie CLI `26.12.2 (4327.12)`** directly inside this repository:

### Project-Scoped `.junie` Configuration
- [`.junie/guidelines.md`](./.junie/guidelines.md) — Encodes our headless physics invariants (`mulberry32` deterministic PRNG, exact 60 Hz / 3,600-tick match clock, zero-dependency offline runtime, zero third-party copyrighted assets) and mandatory pre-commit test gates.
- [`.junie/models/local-ollama.json`](./.junie/models/local-ollama.json) — Custom local-model profile connecting Junie CLI to a local Ollama OpenAI-compatible endpoint (`http://127.0.0.1:11434/v1/chat/completions`, `qwen3:1.7b`), enabling repeatable invariant verification at **$0.00 API cost**.

### Verified Junie CLI `26.12.2` Run Transcript (2026-12-30)
Command executed on Windows (`--trust-project` loads `.junie/guidelines.md` automatically):
```powershell
junie -p . --trust-project --skip-update-check --model custom:local-ollama --max-steps=5 \
  --task "Read .junie/guidelines.md, run node --test tests/engine.test.mjs, and summarize the test results in 3 short bullet points."
```

Observed output (`EXIT CODE 0`, `model_stats_cost=0.0`):
```text
Junie 26.12.2 (4327.12)
Authenticated successfully
Opened file .junie\guidelines.md
Running: node --test tests/engine.test.mjs
  ✔ Fixed-timestep determinism produces identical match outcomes for same seed (36.1242ms)
  ✔ 60-second match progresses cleanly across all 3 phases and ends at exactly 60.0s (11.1426ms)
  ✔ Combo multiplier climbs from x1 to x8 on orb streaks and awards 2x points in Phase 3 (0.6313ms)
  ... (9 / 9 passing, todo 0, duration_ms 254.613)
```

### Live Deployment & Submission Artifacts Verified
- **Playable Live Demo (GitHub Pages HTTPS, HTTP 200):** https://nfnkfnndks-spec.github.io/cloud9-sky-rush/
- **Public Open-Source Repository (MIT License):** https://github.com/nfnkfnndks-spec/cloud9-sky-rush
- **Public HD YouTube Demo Video (0:46):** https://youtu.be/Qcyd3boZwpg
