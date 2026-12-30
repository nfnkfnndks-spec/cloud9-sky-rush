# Cloud9 Sky Rush — JetBrains Junie Project Guidelines

## Architecture & Invariants
- Zero external runtime dependencies: pure HTML5 Canvas + Web Audio API + vanilla ES modules so the game runs identically on offline booth kiosks (`file://`) and GitHub Pages HTTPS.
- `engine.js` must remain headless-runnable under Node.js (`node --test tests/engine.test.mjs`) with deterministic `mulberry32` PRNG and exact 60 Hz (`3,600` ticks = `60.0s`) fixed-timestep accounting.
- Never import or embed copyrighted third-party game assets; all visuals and sound effects are procedurally generated.

## Required Verification Before Any Commit
1. `node --check engine.js ai_coach.js audio.js game.js tools/balance_sim.mjs tests/engine.test.mjs`
2. `node --test tests/engine.test.mjs` (all 9+ invariant tests must pass)
3. `node tools/balance_sim.mjs --json` (`strictSkillOrdering: true`, `zeroRuntimeAnomalies: true`)
