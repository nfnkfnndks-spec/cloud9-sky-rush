# Cloud9 Sky Rush — 60-Second Esports Booth Arena

> **Devpost Cloud9 x JetBrains: Sky's The Limit Hackathon Submission**  
> **Target Track:** Category 3 — Event Mini Game ($6,000 / $2,000) + Bonus Award — Best AI-Powered Workflow Story ($1,000)

**Cloud9 Sky Rush** is a zero-dependency, 60-FPS arcade esports booth mini-game engineered for instant pick-up-and-play crowds on laptops, expo kiosks, and touchscreens. Every run is an adrenaline-packed **60-second** aerial sprint through three escalating phases—backed by procedural Web Audio synthesis, live big-screen Booth Attract Mode, a persistent local Top-10 Booth Leaderboard, an instant deterministic **AI Telemetry Coach**, and 1-click downloadable PNG Match Recap Cards.

![Cloud9 Sky Rush Arena Preview](./preview_1280x720.png)

---

## Why It Fits an Esports Expo Booth

- **Guaranteed 60-Second Throughput:** Unlike roguelikes where new fans die at second 12 and walk away frustrated, unshielded hits reduce combo streak and integrity without prematurely ending the run. Every booth attendee gets the full 60-second crowd rush while high-skill players chase clean `S+` runs (`115,000+`).
- **Zero-Friction Dual Input:** Works seamlessly with **Mouse**, **Touchscreen** (finger-offset tracking + on-screen Overdrive button + double-tap dash), and **WASD / Arrow Keys**.
- **Built-In Live Booth Mode:** Toggle **Booth Mode** on and leave the kiosk running—after 15 seconds idle, a built-in Pro AI Pilot launches a live 60-FPS attract showcase with a pulsing `"PLAY 60s NOW — TAP OR PRESS ANY KEY"` callout. Includes a local `localStorage` Top-10 Leaderboard and safe two-click **Reset Booth** control for event staff.
- **Instant Shareable Takeaway:** At `t = 60.0s`, the **AI Telemetry Coach** analyzes real match data (pickup latency, near-miss bravery, combo flow, Overdrive IQ, and 4-quadrant arena balance), awards an Esports Archetype badge, gives 3 concrete data-cited tips, and renders a crisp `1200×630` **PNG Match Recap Card** client-side.
- **100% Original & Offline-Safe:** Pure procedural HTML5 Canvas vector graphics, procedural Web Audio API sound effects, zero external CDN dependencies, zero copyrighted Riot/LoL/VALORANT assets, works directly via `file://` or GitHub Pages HTTPS.

---

## Gameplay Loop (60 Seconds, 3 Escalating Phases)

| Phase | Window | Arena Mechanics | Point Multiplier |
| :--- | :--- | :--- | :---: |
| **Phase 1: Warmup** | `0–20s` | Cloud Orbs, 3-node Precision Chains, telegraphed Crimson Pulse Lasers | `1x` |
| **Phase 2: Sky Surge** | `20–40s` | Faster 4-node Precision Chains, Sweep Beams with skill corridors, Vortex Mines, emerald **Aegis Shield** pickups | `1x` |
| **Phase 3: Limit Break** | `40–60s` | Rhythmic **Dual-Beam Boss Patterns**, 5-node Chains, passive Overdrive trickle, dramatic arena lighting shift | **`2x` ALL POINTS** |

### Controls

| Action | Mouse / Touch | Keyboard |
| :--- | :--- | :--- |
| **Pilot Sky Core** | Move cursor or drag finger (touch auto-offsets above finger) | `W A S D` or `Arrow Keys` |
| **Overdrive Dash** (at 100%) | Right-Click, Double-Tap canvas, or tap HUD `OVERDRIVE` button | `Space` or `Shift` |
| **Mute / Unmute Audio** | Click `🔊` button | `M` |

**Overdrive Dash (`2.4s`)** grants full invulnerability, `+45%` speed, magnetic orb/chain pull (`195px` radius), pauses combo decay, and **vaporizes colliding hazards** for high-multiplier `OVERDRIVE CLEAR` bonuses.

---

## Architecture

Every module uses a zero-bundler universal wrapper so the exact same code runs directly in a browser over `file://`, on GitHub Pages HTTPS, and headlessly inside Node.js for deterministic verification and Monte-Carlo balancing:

```text
03-Devpost-Cloud9-2.5万美元小游戏/
├── index.html                  # Booth-ready HUD, Lobby, Leaderboard & AI Coach UI
├── styles.css                  # Deep midnight (#060B18) & sky-blue (#00AEEF) esports styling
├── engine.js                   # Deterministic 60Hz fixed-timestep physics, scoring, leaderboard & AI Bot
├── ai_coach.js                 # Real-telemetry 5-axis analyzer, Archetypes, tips & 1200x630 PNG card renderer
├── audio.js                    # Zero-asset procedural Web Audio API synthesizer (pentatonic combo chimes)
├── game.js                     # Canvas 2D vector renderer, FX pools (particles/shockwaves/shake), input & loop
├── tests/
│   └── engine.test.mjs         # 9 automated Node unit & invariant tests (node --test)
├── tools/
│   ├── balance_sim.mjs         # 1,000-run Monte-Carlo balance simulator (3.6M physics ticks)
│   └── balance_results.json    # Real captured statistical output from 1,000 simulated matches
├── AI_SHOWCASE.md              # Best AI-Powered Workflow Story + JetBrains IDE integration checklist
├── DEVPOST_SUBMISSION_COPY.md  # Ready-to-paste Devpost copy + 90s demo video script
├── preview_1280x720.png        # Live headless-Chrome rendered arena screenshot
├── cloud9_sky_rush_demo_1080p.mp4 # 45-second 1080p gameplay & AI Coach showcase video
├── .nojekyll                   # Clean GitHub Pages static publishing
└── LICENSE                     # MIT License
```

---

## Run Locally & Verify

### Play Instantly
- **Option A (Zero Setup):** Double-click `index.html` in Chrome, Edge, Firefox, or Safari (`file://` fully supported).
- **Option B (Local Static Server / JetBrains Preview):** Open the folder in **JetBrains WebStorm** or **PyCharm** and click the built-in browser preview icon on `index.html`, or run any static HTTP server.

### Run Automated Tests & 1,000-Run Balance Simulation (Node 20+)
```bash
# 1. Syntax check all modules
node --check engine.js && node --check ai_coach.js && node --check audio.js && node --check game.js

# 2. Run deterministic engine, physics, leaderboard & AI Coach tests
node --test tests/engine.test.mjs

# 3. Run the 1,000-match (3.6M physics ticks) Monte-Carlo balance simulator
node tools/balance_sim.mjs
```

---

## Static Deployment (GitHub Pages)

Because `.nojekyll` is included and all scripts use relative paths with zero build step:
1. Push this directory to a GitHub repository.
2. Enable **Settings → Pages → Deploy from branch (`main` / root)**.
3. Your live Cloud9 Sky Rush booth kiosk URL is online in under 60 seconds.

---

## License

Released under the [MIT License](./LICENSE).
