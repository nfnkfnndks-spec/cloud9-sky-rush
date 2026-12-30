(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.Cloud9Engine = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const WORLD_W = 1280;
  const WORLD_H = 720;
  const ARENA_PAD_X = 48;
  const ARENA_PAD_TOP = 82;
  const ARENA_PAD_BOTTOM = 48;
  const FIXED_DT = 1 / 60;
  const MATCH_DURATION = 60.0;
  const PLAYER_RADIUS = 16;
  const BASE_MAX_SPEED = 560;
  const OVERDRIVE_SPEED_MULT = 1.45;
  const OVERDRIVE_DURATION = 2.4;
  const OVERDRIVE_MAGNET_RADIUS = 195;
  const NEAR_MISS_MARGIN = 34;
  const MAX_MULTIPLIER = 8;
  const LEADERBOARD_KEY = 'c9_sky_rush_leaderboard_v1';

  const PHASES = [
    { id: 1, name: 'WARMUP', subtitle: 'Build your combo rhythm', start: 0, end: 20, scoreBonus: 1, comboDecay: 4.5, accent: '#00AEEF' },
    { id: 2, name: 'SKY SURGE', subtitle: 'Faster chains + Aegis Shields', start: 20, end: 40, scoreBonus: 1, comboDecay: 4.2, accent: '#5CE1FF' },
    { id: 3, name: 'LIMIT BREAK', subtitle: '2X POINTS · Dual-Beam Overdrive', start: 40, end: 60, scoreBonus: 2, comboDecay: 4.0, accent: '#FFD166' }
  ];

  const DEFAULT_LEADERBOARD = [
    { handle: 'C9-STRATOS', score: 121400, rank: 'S+', archetype: 'Unstoppable Limit-Breaker', maxMult: 8, nearMisses: 21, date: '2026-12-28' },
    { handle: 'JET-APEX', score: 108950, rank: 'S', archetype: 'Overdrive Striker', maxMult: 8, nearMisses: 18, date: '2026-12-28' },
    { handle: 'SKY-KESTREL', score: 97400, rank: 'S', archetype: 'Precision Clutch', maxMult: 8, nearMisses: 22, date: '2026-12-27' },
    { handle: 'AERO-PULSE', score: 86200, rank: 'A', archetype: 'Overdrive Striker', maxMult: 8, nearMisses: 16, date: '2026-12-27' },
    { handle: 'NOVA-DRIFT', score: 72850, rank: 'A', archetype: 'Sky Tactician', maxMult: 8, nearMisses: 14, date: '2026-12-26' },
    { handle: 'CLOUD-VEX', score: 56400, rank: 'B', archetype: 'Precision Clutch', maxMult: 7, nearMisses: 13, date: '2026-12-26' },
    { handle: 'BOOTH-ACE', score: 41200, rank: 'B', archetype: 'Sky Tactician', maxMult: 6, nearMisses: 9, date: '2026-12-25' },
    { handle: 'ROOKIE-9', score: 26800, rank: 'C', archetype: 'Sky Tactician', maxMult: 5, nearMisses: 6, date: '2026-12-25' }
  ];

  function createRng(seed) {
    let s = (seed >>> 0) || 0x9e3779b9;
    return function next() {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function hypot(dx, dy) {
    return Math.sqrt(dx * dx + dy * dy);
  }

  function distPointToSegment(px, py, x1, y1, x2, y2) {
    const vx = x2 - x1;
    const vy = y2 - y1;
    const lenSq = vx * vx + vy * vy;
    if (lenSq <= 1e-6) return hypot(px - x1, py - y1);
    const t = clamp(((px - x1) * vx + (py - y1) * vy) / lenSq, 0, 1);
    const cx = x1 + t * vx;
    const cy = y1 + t * vy;
    return hypot(px - cx, py - cy);
  }

  function getPhaseForTime(elapsed) {
    if (elapsed >= 40) return PHASES[2];
    if (elapsed >= 20) return PHASES[1];
    return PHASES[0];
  }

  function sanitizeHandle(raw) {
    const cleaned = String(raw || '')
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '')
      .slice(0, 14);
    return cleaned || 'SKY-PILOT';
  }

  function createMatchState(options) {
    const opts = options || {};
    const seed = typeof opts.seed === 'number' ? opts.seed : 20270112;
    const rng = createRng(seed);

    return {
      seed,
      rng,
      handle: sanitizeHandle(opts.handle),
      tick: 0,
      elapsed: 0,
      remaining: MATCH_DURATION,
      finished: false,
      phaseId: 1,
      score: 0,
      streak: 0,
      multiplier: 1,
      comboTimer: 0,
      overdriveCharge: 35,
      overdriveTimer: 0,
      nextEntityId: 1,
      player: {
        x: WORLD_W * 0.5,
        y: WORLD_H * 0.54,
        vx: 0,
        vy: 0,
        angle: -Math.PI / 2,
        radius: PLAYER_RADIUS,
        shield: false,
        hitInvuln: 0
      },
      orbs: [],
      chains: [],
      shields: [],
      hazards: [],
      timers: {
        orb: 0.25,
        chain: 2.2,
        laser: 1.8,
        mine: 3.0,
        sweep: 5.0,
        shield: 4.5,
        boss: 1.2,
        timelineSample: 0
      },
      events: [],
      telemetry: {
        orbsSpawned: 0,
        orbsCollected: 0,
        chainsSpawned: 0,
        chainsCompleted: 0,
        chainNodesHit: 0,
        nearMisses: 0,
        hitsTaken: 0,
        shieldPickups: 0,
        shieldBlocks: 0,
        hazardsVaporized: 0,
        maxComboStreak: 0,
        maxMultiplier: 1,
        overdriveActivations: 0,
        overdriveReadySeconds: 0,
        overdrivePointsEarned: 0,
        pickupLatencySumMs: 0,
        pickupLatencyCount: 0,
        phaseScores: [0, 0, 0],
        quadrantTime: [0, 0, 0, 0],
        distanceTraveled: 0,
        scoreTimeline: [{ t: 0, score: 0, mult: 1 }]
      }
    };
  }

  function randomArenaPoint(rng, margin) {
    const m = margin || 36;
    const x = ARENA_PAD_X + m + rng() * (WORLD_W - (ARENA_PAD_X + m) * 2);
    const y = ARENA_PAD_TOP + m + rng() * (WORLD_H - ARENA_PAD_TOP - ARENA_PAD_BOTTOM - m * 2);
    return { x, y };
  }

  function pushEvent(state, type, payload) {
    state.events.push(Object.assign({ type, t: state.elapsed }, payload || {}));
  }

  function awardPoints(state, basePoints, source, x, y, extraLabel) {
    const phase = getPhaseForTime(state.elapsed);
    const pts = Math.round(basePoints * state.multiplier * phase.scoreBonus);
    state.score += pts;
    state.telemetry.phaseScores[phase.id - 1] += pts;
    if (state.overdriveTimer > 0) {
      state.telemetry.overdrivePointsEarned += pts;
    }
    pushEvent(state, 'score', {
      points: pts,
      basePoints,
      source,
      x: typeof x === 'number' ? x : state.player.x,
      y: typeof y === 'number' ? y : state.player.y,
      label: extraLabel || ('+' + pts)
    });
    return pts;
  }

  function bumpCombo(state, steps) {
    const phase = getPhaseForTime(state.elapsed);
    state.streak += steps || 1;
    state.multiplier = Math.min(MAX_MULTIPLIER, 1 + Math.floor(state.streak / 4));
    state.comboTimer = phase.comboDecay;
    if (state.streak > state.telemetry.maxComboStreak) {
      state.telemetry.maxComboStreak = state.streak;
    }
    if (state.multiplier > state.telemetry.maxMultiplier) {
      state.telemetry.maxMultiplier = state.multiplier;
    }
  }

  function addOverdriveCharge(state, amount) {
    if (state.overdriveTimer > 0) return;
    const prev = state.overdriveCharge;
    state.overdriveCharge = clamp(state.overdriveCharge + amount, 0, 100);
    if (prev < 100 && state.overdriveCharge >= 100) {
      pushEvent(state, 'overdrive_ready', { x: state.player.x, y: state.player.y });
    }
  }

  function activateOverdrive(state) {
    if (state.finished || state.overdriveTimer > 0 || state.overdriveCharge < 100) {
      return false;
    }
    state.overdriveCharge = 0;
    state.overdriveTimer = OVERDRIVE_DURATION;
    state.telemetry.overdriveActivations += 1;
    const phase = getPhaseForTime(state.elapsed);
    state.comboTimer = Math.max(state.comboTimer, phase.comboDecay);
    awardPoints(state, 90, 'overdrive_start', state.player.x, state.player.y, 'OVERDRIVE! +');
    pushEvent(state, 'overdrive_start', { x: state.player.x, y: state.player.y });
    return true;
  }

  function spawnOrb(state) {
    if (state.orbs.length >= 9) return null;
    let pt = randomArenaPoint(state.rng, 32);
    for (let i = 0; i < 6; i++) {
      if (hypot(pt.x - state.player.x, pt.y - state.player.y) > 130) break;
      pt = randomArenaPoint(state.rng, 32);
    }
    const orb = {
      id: state.nextEntityId++,
      x: pt.x,
      y: pt.y,
      radius: 14,
      spawnedAt: state.elapsed,
      life: 7.2,
      maxLife: 7.2,
      pulse: state.rng() * Math.PI * 2
    };
    state.orbs.push(orb);
    state.telemetry.orbsSpawned += 1;
    return orb;
  }

  function spawnPrecisionChain(state) {
    if (state.chains.length >= 1) return null;
    const phaseId = state.phaseId;
    const count = phaseId === 1 ? 3 : (phaseId === 2 ? 4 : 5);
    const start = randomArenaPoint(state.rng, 90);
    const angle0 = state.rng() * Math.PI * 2;
    const turn = (state.rng() > 0.5 ? 1 : -1) * (0.35 + state.rng() * 0.28);
    const stepDist = 96;
    const nodes = [];
    let cx = start.x;
    let cy = start.y;
    let ang = angle0;

    for (let i = 0; i < count; i++) {
      cx = clamp(cx, ARENA_PAD_X + 54, WORLD_W - ARENA_PAD_X - 54);
      cy = clamp(cy, ARENA_PAD_TOP + 54, WORLD_H - ARENA_PAD_BOTTOM - 54);
      nodes.push({
        x: cx,
        y: cy,
        radius: 16,
        collected: false,
        spawnedAt: state.elapsed
      });
      ang += turn;
      let nx = cx + Math.cos(ang) * stepDist;
      let ny = cy + Math.sin(ang) * stepDist;
      if (nx < ARENA_PAD_X + 60 || nx > WORLD_W - ARENA_PAD_X - 60) {
        ang = Math.PI - ang;
        nx = cx + Math.cos(ang) * stepDist;
      }
      if (ny < ARENA_PAD_TOP + 60 || ny > WORLD_H - ARENA_PAD_BOTTOM - 60) {
        ang = -ang;
        ny = cy + Math.sin(ang) * stepDist;
      }
      cx = nx;
      cy = ny;
    }

    const chain = {
      id: state.nextEntityId++,
      nodes,
      nextIndex: 0,
      life: 8.6,
      maxLife: 8.6
    };
    state.chains.push(chain);
    state.telemetry.chainsSpawned += 1;
    return chain;
  }

  function spawnShieldPickup(state) {
    if (state.shields.length >= 1) return null;
    const pt = randomArenaPoint(state.rng, 52);
    const pickup = {
      id: state.nextEntityId++,
      x: pt.x,
      y: pt.y,
      radius: 16,
      life: 8.5,
      maxLife: 8.5,
      pulse: 0
    };
    state.shields.push(pickup);
    return pickup;
  }

  function makeBeamEndpoints(cx, cy, angle, halfLen) {
    const dx = Math.cos(angle) * halfLen;
    const dy = Math.sin(angle) * halfLen;
    return { x1: cx - dx, y1: cy - dy, x2: cx + dx, y2: cy + dy };
  }

  function spawnPulseLaser(state) {
    const phaseId = state.phaseId;
    const telegraph = phaseId === 1 ? 0.95 : (phaseId === 2 ? 0.80 : 0.70);
    const activeDur = 0.65;
    const mode = state.rng();
    let x1, y1, x2, y2;

    if (mode < 0.42) {
      // Horizontal laser biased near player band but always dodgeable
      const targetY = clamp(
        state.player.y + (state.rng() - 0.5) * 260,
        ARENA_PAD_TOP + 34,
        WORLD_H - ARENA_PAD_BOTTOM - 34
      );
      x1 = ARENA_PAD_X - 10;
      y1 = targetY;
      x2 = WORLD_W - ARENA_PAD_X + 10;
      y2 = targetY;
    } else if (mode < 0.80) {
      const targetX = clamp(
        state.player.x + (state.rng() - 0.5) * 340,
        ARENA_PAD_X + 44,
        WORLD_W - ARENA_PAD_X - 44
      );
      x1 = targetX;
      y1 = ARENA_PAD_TOP - 10;
      x2 = targetX;
      y2 = WORLD_H - ARENA_PAD_BOTTOM + 10;
    } else {
      const cx = clamp(state.player.x + (state.rng() - 0.5) * 220, 260, WORLD_W - 260);
      const cy = clamp(state.player.y + (state.rng() - 0.5) * 180, 180, WORLD_H - 180);
      const ang = (state.rng() > 0.5 ? 1 : -1) * (0.45 + state.rng() * 0.45);
      const pts = makeBeamEndpoints(cx, cy, ang, 760);
      x1 = pts.x1; y1 = pts.y1; x2 = pts.x2; y2 = pts.y2;
    }

    const beam = {
      id: state.nextEntityId++,
      kind: 'laser',
      x1, y1, x2, y2,
      halfWidth: 12,
      telegraph,
      maxTelegraph: telegraph,
      activeTime: activeDur,
      maxActiveTime: activeDur,
      state: 'telegraph',
      nearMissed: false,
      vaporized: false
    };
    state.hazards.push(beam);
    return beam;
  }

  function spawnSweepBeam(state) {
    const horizontal = state.rng() > 0.5;
    const dir = state.rng() > 0.5 ? 1 : -1;
    const telegraph = 0.85;
    const activeDur = 2.15;
    let x1, y1, x2, y2, vx = 0, vy = 0;

    if (horizontal) {
      const startY = dir > 0 ? ARENA_PAD_TOP + 26 : WORLD_H - ARENA_PAD_BOTTOM - 26;
      const gapStart = ARENA_PAD_X + 160 + state.rng() * (WORLD_W - ARENA_PAD_X * 2 - 480);
      const gapW = 190;
      vy = dir * 185;
      // Split into two segments leaving a crisp playable gap
      const segA = {
        id: state.nextEntityId++,
        kind: 'sweep',
        x1: ARENA_PAD_X, y1: startY, x2: gapStart, y2: startY,
        vx: 0, vy, halfWidth: 12,
        telegraph, maxTelegraph: telegraph,
        activeTime: activeDur, maxActiveTime: activeDur,
        state: 'telegraph', nearMissed: false, vaporized: false
      };
      const segB = {
        id: state.nextEntityId++,
        kind: 'sweep',
        x1: gapStart + gapW, y1: startY, x2: WORLD_W - ARENA_PAD_X, y2: startY,
        vx: 0, vy, halfWidth: 12,
        telegraph, maxTelegraph: telegraph,
        activeTime: activeDur, maxActiveTime: activeDur,
        state: 'telegraph', nearMissed: false, vaporized: false
      };
      state.hazards.push(segA, segB);
      return [segA, segB];
    } else {
      const startX = dir > 0 ? ARENA_PAD_X + 26 : WORLD_W - ARENA_PAD_X - 26;
      const gapStart = ARENA_PAD_TOP + 110 + state.rng() * (WORLD_H - ARENA_PAD_TOP - ARENA_PAD_BOTTOM - 370);
      const gapH = 175;
      vx = dir * 240;
      const segA = {
        id: state.nextEntityId++,
        kind: 'sweep',
        x1: startX, y1: ARENA_PAD_TOP, x2: startX, y2: gapStart,
        vx, vy: 0, halfWidth: 12,
        telegraph, maxTelegraph: telegraph,
        activeTime: activeDur, maxActiveTime: activeDur,
        state: 'telegraph', nearMissed: false, vaporized: false
      };
      const segB = {
        id: state.nextEntityId++,
        kind: 'sweep',
        x1: startX, y1: gapStart + gapH, x2: startX, y2: WORLD_H - ARENA_PAD_BOTTOM,
        vx, vy: 0, halfWidth: 12,
        telegraph, maxTelegraph: telegraph,
        activeTime: activeDur, maxActiveTime: activeDur,
        state: 'telegraph', nearMissed: false, vaporized: false
      };
      state.hazards.push(segA, segB);
      return [segA, segB];
    }
  }

  function spawnVortexMine(state) {
    let pt = randomArenaPoint(state.rng, 44);
    for (let i = 0; i < 8; i++) {
      if (hypot(pt.x - state.player.x, pt.y - state.player.y) > 190) break;
      pt = randomArenaPoint(state.rng, 44);
    }
    const ang = state.rng() * Math.PI * 2;
    const spd = state.phaseId === 3 ? 115 : 82;
    const mine = {
      id: state.nextEntityId++,
      kind: 'mine',
      x: pt.x,
      y: pt.y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      radius: 18,
      telegraph: 0.78,
      maxTelegraph: 0.78,
      activeTime: 6.2,
      maxActiveTime: 6.2,
      state: 'telegraph',
      spin: state.rng() * Math.PI * 2,
      nearMissed: false,
      vaporized: false
    };
    state.hazards.push(mine);
    return mine;
  }

  function spawnDualBeamBossPattern(state) {
    const patternType = Math.floor(state.rng() * 3);
    const telegraph = 0.78;
    const activeDur = 0.75;
    const beams = [];

    if (patternType === 0) {
      // Twin horizontal corridor framing player vertically
      const centerY = clamp(state.player.y, ARENA_PAD_TOP + 130, WORLD_H - ARENA_PAD_BOTTOM - 130);
      const offset = 96;
      beams.push(
        { x1: ARENA_PAD_X - 10, y1: centerY - offset, x2: WORLD_W - ARENA_PAD_X + 10, y2: centerY - offset },
        { x1: ARENA_PAD_X - 10, y1: centerY + offset, x2: WORLD_W - ARENA_PAD_X + 10, y2: centerY + offset }
      );
    } else if (patternType === 1) {
      // Twin X-cross centered with safe offset from player
      const cx = WORLD_W * 0.5 + (state.rng() - 0.5) * 260;
      const cy = WORLD_H * 0.52 + (state.rng() - 0.5) * 140;
      beams.push(
        makeBeamEndpoints(cx, cy, Math.PI * 0.22, 820),
        makeBeamEndpoints(cx, cy, -Math.PI * 0.22, 820)
      );
    } else {
      // Twin vertical + horizontal crosshairs offset from player
      const tx = clamp(state.player.x + (state.rng() > 0.5 ? 110 : -110), ARENA_PAD_X + 80, WORLD_W - ARENA_PAD_X - 80);
      const ty = clamp(state.player.y + (state.rng() > 0.5 ? 95 : -95), ARENA_PAD_TOP + 70, WORLD_H - ARENA_PAD_BOTTOM - 70);
      beams.push(
        { x1: tx, y1: ARENA_PAD_TOP - 10, x2: tx, y2: WORLD_H - ARENA_PAD_BOTTOM + 10 },
        { x1: ARENA_PAD_X - 10, y1: ty, x2: WORLD_W - ARENA_PAD_X + 10, y2: ty }
      );
    }

    const created = beams.map(function (b) {
      return {
        id: state.nextEntityId++,
        kind: 'boss_beam',
        x1: b.x1, y1: b.y1, x2: b.x2, y2: b.y2,
        halfWidth: 13,
        telegraph,
        maxTelegraph: telegraph,
        activeTime: activeDur,
        maxActiveTime: activeDur,
        state: 'telegraph',
        nearMissed: false,
        vaporized: false
      };
    });
    state.hazards.push.apply(state.hazards, created);
    return created;
  }

  function updateSpawners(state, dt) {
    const p = state.phaseId;

    // Cloud orbs
    state.timers.orb -= dt;
    if (state.timers.orb <= 0) {
      spawnOrb(state);
      state.timers.orb = p === 1 ? 0.88 : (p === 2 ? 0.72 : 0.60);
    }

    // Precision chains
    state.timers.chain -= dt;
    if (state.timers.chain <= 0) {
      spawnPrecisionChain(state);
      state.timers.chain = p === 1 ? 8.2 : (p === 2 ? 6.8 : 6.0);
    }

    // Pulse lasers
    state.timers.laser -= dt;
    if (state.timers.laser <= 0) {
      spawnPulseLaser(state);
      state.timers.laser = p === 1 ? 2.15 : (p === 2 ? 1.75 : 1.55);
    }

    // Phase 2+ hazards & shields
    if (p >= 2) {
      state.timers.mine -= dt;
      if (state.timers.mine <= 0) {
        spawnVortexMine(state);
        state.timers.mine = p === 2 ? 3.2 : 2.5;
      }

      state.timers.sweep -= dt;
      if (state.timers.sweep <= 0) {
        spawnSweepBeam(state);
        state.timers.sweep = p === 2 ? 6.6 : 5.6;
      }

      state.timers.shield -= dt;
      if (state.timers.shield <= 0) {
        spawnShieldPickup(state);
        state.timers.shield = 9.2;
      }
    }

    // Phase 3 Dual-Beam Boss Patterns
    if (p === 3) {
      state.timers.boss -= dt;
      if (state.timers.boss <= 0) {
        spawnDualBeamBossPattern(state);
        state.timers.boss = 3.5;
      }
    }
  }

  function updatePlayer(state, input, dt) {
    const p = state.player;
    const inp = input || {};
    const speedCap = typeof inp.speedScale === 'number' ? clamp(inp.speedScale, 0.3, 1.0) : 1.0;
    const maxSpeed = BASE_MAX_SPEED * speedCap * (state.overdriveTimer > 0 ? OVERDRIVE_SPEED_MULT : 1);

    const kx = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
    const ky = (inp.down ? 1 : 0) - (inp.up ? 1 : 0);

    if (kx !== 0 || ky !== 0) {
      const len = hypot(kx, ky) || 1;
      const targetVx = (kx / len) * maxSpeed;
      const targetVy = (ky / len) * maxSpeed;
      const blend = Math.min(1, dt * 16);
      p.vx += (targetVx - p.vx) * blend;
      p.vy += (targetVy - p.vy) * blend;
    } else if (inp.pointerActive && typeof inp.pointerX === 'number' && typeof inp.pointerY === 'number') {
      const dx = inp.pointerX - p.x;
      const dy = inp.pointerY - p.y;
      const dist = hypot(dx, dy);
      if (dist > 2) {
        const desiredSpeed = Math.min(maxSpeed, dist * 13.5);
        const tvx = (dx / dist) * desiredSpeed;
        const tvy = (dy / dist) * desiredSpeed;
        const blend = Math.min(1, dt * 18);
        p.vx += (tvx - p.vx) * blend;
        p.vy += (tvy - p.vy) * blend;
      } else {
        p.vx *= Math.max(0, 1 - dt * 16);
        p.vy *= Math.max(0, 1 - dt * 16);
      }
    } else {
      const damp = Math.max(0, 1 - dt * 9.5);
      p.vx *= damp;
      p.vy *= damp;
    }

    const prevX = p.x;
    const prevY = p.y;
    p.x = clamp(p.x + p.vx * dt, ARENA_PAD_X + p.radius, WORLD_W - ARENA_PAD_X - p.radius);
    p.y = clamp(p.y + p.vy * dt, ARENA_PAD_TOP + p.radius, WORLD_H - ARENA_PAD_BOTTOM - p.radius);

    const moved = hypot(p.x - prevX, p.y - prevY);
    state.telemetry.distanceTraveled += moved;

    if (hypot(p.vx, p.vy) > 18) {
      p.angle = Math.atan2(p.vy, p.vx);
    }

    if (p.hitInvuln > 0) {
      p.hitInvuln = Math.max(0, p.hitInvuln - dt);
    }

    // Track 4-quadrant heat-zone balance
    const qx = p.x >= WORLD_W * 0.5 ? 1 : 0;
    const qy = p.y >= (ARENA_PAD_TOP + (WORLD_H - ARENA_PAD_TOP - ARENA_PAD_BOTTOM) * 0.5) ? 2 : 0;
    state.telemetry.quadrantTime[qx + qy] += dt;
  }

  function applyMagnet(target, player, dt) {
    const dx = player.x - target.x;
    const dy = player.y - target.y;
    const d = hypot(dx, dy);
    if (d > 1 && d < OVERDRIVE_MAGNET_RADIUS) {
      const pull = 560 * dt;
      target.x += (dx / d) * pull;
      target.y += (dy / d) * pull;
    }
  }

  function handlePlayerHit(state, hazard) {
    const p = state.player;
    if (state.overdriveTimer > 0) {
      // Vaporize hazard during Overdrive!
      hazard.vaporized = true;
      state.telemetry.hazardsVaporized += 1;
      bumpCombo(state, 1);
      awardPoints(state, 110, 'overdrive_clear', p.x, p.y, 'OVERDRIVE CLEAR +');
      pushEvent(state, 'overdrive_clear', { x: p.x, y: p.y, kind: hazard.kind });
      return;
    }

    if (p.hitInvuln > 0) return;

    if (p.shield) {
      p.shield = false;
      p.hitInvuln = 1.05;
      state.comboTimer = Math.max(state.comboTimer, 2.5);
      state.telemetry.shieldBlocks += 1;
      if (hazard.kind === 'mine') hazard.vaporized = true;
      pushEvent(state, 'shield_block', { x: p.x, y: p.y });
      return;
    }

    // Unshielded hit — never ends the 60s booth run early; reduces combo & score integrity
    p.hitInvuln = 1.15;
    state.telemetry.hitsTaken += 1;
    state.streak = Math.floor(state.streak * 0.40);
    state.multiplier = Math.min(MAX_MULTIPLIER, 1 + Math.floor(state.streak / 4));
    const penalty = Math.min(state.score, 250);
    state.score -= penalty;
    if (hazard.kind === 'mine') hazard.vaporized = true;
    pushEvent(state, 'hit', { x: p.x, y: p.y, penalty });
  }

  function updatePickups(state, dt) {
    const p = state.player;
    const isOverdrive = state.overdriveTimer > 0;

    // Cloud Orbs
    for (let i = state.orbs.length - 1; i >= 0; i--) {
      const orb = state.orbs[i];
      orb.life -= dt;
      orb.pulse += dt * 4.5;
      if (isOverdrive) applyMagnet(orb, p, dt);

      const d = hypot(p.x - orb.x, p.y - orb.y);
      if (d <= p.radius + orb.radius + 4) {
        const latencyMs = Math.max(50, (state.elapsed - orb.spawnedAt) * 1000);
        state.telemetry.orbsCollected += 1;
        state.telemetry.pickupLatencySumMs += latencyMs;
        state.telemetry.pickupLatencyCount += 1;
        bumpCombo(state, 1);
        addOverdriveCharge(state, 9);
        awardPoints(state, 35, 'orb', orb.x, orb.y);
        pushEvent(state, 'orb', { x: orb.x, y: orb.y, multiplier: state.multiplier });
        state.orbs.splice(i, 1);
        continue;
      }

      if (orb.life <= 0) {
        state.orbs.splice(i, 1);
      }
    }

    // Precision Chains
    for (let i = state.chains.length - 1; i >= 0; i--) {
      const chain = state.chains[i];
      chain.life -= dt;
      const activeNode = chain.nodes[chain.nextIndex];
      if (activeNode) {
        if (isOverdrive) applyMagnet(activeNode, p, dt);
        const d = hypot(p.x - activeNode.x, p.y - activeNode.y);
        if (d <= p.radius + activeNode.radius + 6) {
          activeNode.collected = true;
          const idx = chain.nextIndex;
          chain.nextIndex += 1;
          state.telemetry.chainNodesHit += 1;
          const latencyMs = Math.max(50, (state.elapsed - activeNode.spawnedAt) * 1000);
          state.telemetry.pickupLatencySumMs += latencyMs;
          state.telemetry.pickupLatencyCount += 1;

          bumpCombo(state, 1);
          addOverdriveCharge(state, 6);
          awardPoints(state, 45 + idx * 12, 'chain_node', activeNode.x, activeNode.y);
          pushEvent(state, 'chain_node', { x: activeNode.x, y: activeNode.y, index: idx, multiplier: state.multiplier });

          if (chain.nextIndex >= chain.nodes.length) {
            state.telemetry.chainsCompleted += 1;
            bumpCombo(state, 2);
            addOverdriveCharge(state, 18);
            awardPoints(state, 160, 'chain_complete', activeNode.x, activeNode.y, 'CHAIN PERFECT +');
            pushEvent(state, 'chain_complete', { x: activeNode.x, y: activeNode.y });
            state.chains.splice(i, 1);
            continue;
          }
        }
      }

      if (chain.life <= 0) {
        state.chains.splice(i, 1);
      }
    }

    // Shield Pickups
    for (let i = state.shields.length - 1; i >= 0; i--) {
      const sh = state.shields[i];
      sh.life -= dt;
      sh.pulse += dt * 4;
      if (isOverdrive) applyMagnet(sh, p, dt);
      const d = hypot(p.x - sh.x, p.y - sh.y);
      if (d <= p.radius + sh.radius + 5) {
        state.telemetry.shieldPickups += 1;
        if (p.shield) {
          awardPoints(state, 140, 'shield_overcharge', sh.x, sh.y, 'SHIELD OVERCHARGE +');
          addOverdriveCharge(state, 15);
        } else {
          p.shield = true;
          awardPoints(state, 55, 'shield', sh.x, sh.y, 'AEGIS SHIELD +');
        }
        pushEvent(state, 'shield_pickup', { x: sh.x, y: sh.y });
        state.shields.splice(i, 1);
        continue;
      }
      if (sh.life <= 0) {
        state.shields.splice(i, 1);
      }
    }
  }

  function updateHazards(state, dt) {
    const p = state.player;

    for (let i = state.hazards.length - 1; i >= 0; i--) {
      const h = state.hazards[i];
      if (h.vaporized) {
        state.hazards.splice(i, 1);
        continue;
      }

      if (h.state === 'telegraph') {
        h.telegraph -= dt;
        if (h.telegraph <= 0) {
          h.state = 'active';
          pushEvent(state, 'hazard_fire', { kind: h.kind });
        }
      } else {
        h.activeTime -= dt;
        if (h.kind === 'sweep') {
          h.x1 += h.vx * dt;
          h.x2 += h.vx * dt;
          h.y1 += h.vy * dt;
          h.y2 += h.vy * dt;
        } else if (h.kind === 'mine') {
          h.x += h.vx * dt;
          h.y += h.vy * dt;
          h.spin += dt * 3.5;
          if (h.x < ARENA_PAD_X + h.radius || h.x > WORLD_W - ARENA_PAD_X - h.radius) {
            h.vx = -h.vx;
            h.x = clamp(h.x, ARENA_PAD_X + h.radius, WORLD_W - ARENA_PAD_X - h.radius);
          }
          if (h.y < ARENA_PAD_TOP + h.radius || h.y > WORLD_H - ARENA_PAD_BOTTOM - h.radius) {
            h.vy = -h.vy;
            h.y = clamp(h.y, ARENA_PAD_TOP + h.radius, WORLD_H - ARENA_PAD_BOTTOM - h.radius);
          }
        }

        // Compute distance to player edge
        let edgeDist = Infinity;
        if (h.kind === 'mine') {
          edgeDist = hypot(p.x - h.x, p.y - h.y) - (p.radius + h.radius);
        } else {
          edgeDist = distPointToSegment(p.x, p.y, h.x1, h.y1, h.x2, h.y2) - (p.radius + h.halfWidth);
        }

        if (edgeDist <= 0) {
          handlePlayerHit(state, h);
        } else if (
          edgeDist <= NEAR_MISS_MARGIN &&
          !h.nearMissed &&
          state.overdriveTimer <= 0 &&
          p.hitInvuln <= 0
        ) {
          h.nearMissed = true;
          state.telemetry.nearMisses += 1;
          bumpCombo(state, 1);
          addOverdriveCharge(state, 14);
          awardPoints(state, 65, 'near_miss', p.x, p.y, 'NEAR MISS +');
          pushEvent(state, 'near_miss', { x: p.x, y: p.y, multiplier: state.multiplier });
        }

        if (h.activeTime <= 0 || h.vaporized) {
          state.hazards.splice(i, 1);
        }
      }
    }
  }

  function stepMatch(state, input, dt) {
    if (state.finished) return state;
    const stepDt = typeof dt === 'number' ? dt : FIXED_DT;
    state.events = [];

    const prevPhaseId = state.phaseId;
    state.tick += 1;
    const rawElapsed = Math.abs(stepDt - FIXED_DT) < 1e-9
      ? state.tick * FIXED_DT
      : (state.elapsed + stepDt);
    state.elapsed = (MATCH_DURATION - rawElapsed <= 1e-6) ? MATCH_DURATION : Math.min(MATCH_DURATION, rawElapsed);
    state.remaining = Math.max(0, MATCH_DURATION - state.elapsed);

    const phase = getPhaseForTime(state.elapsed);
    state.phaseId = phase.id;
    if (phase.id !== prevPhaseId) {
      pushEvent(state, 'phase_shift', { phaseId: phase.id, name: phase.name, subtitle: phase.subtitle });
      if (phase.id === 3) {
        addOverdriveCharge(state, 25);
      }
    }

    // Overdrive input
    if (input && input.overdrive) {
      activateOverdrive(state);
    }

    // Overdrive timer & passive phase-3 recharge
    if (state.overdriveTimer > 0) {
      state.overdriveTimer = Math.max(0, state.overdriveTimer - stepDt);
      if (state.overdriveTimer === 0) {
        pushEvent(state, 'overdrive_end', { x: state.player.x, y: state.player.y });
      }
    } else {
      if (state.overdriveCharge >= 100) {
        state.telemetry.overdriveReadySeconds += stepDt;
      } else if (state.phaseId === 3) {
        addOverdriveCharge(state, 2.5 * stepDt);
      }
    }

    // Combo decay (paused during Overdrive)
    if (state.multiplier > 1 && state.overdriveTimer <= 0) {
      state.comboTimer -= stepDt;
      if (state.comboTimer <= 0) {
        const nextMult = Math.max(1, state.multiplier - 1);
        state.multiplier = nextMult;
        state.streak = (nextMult - 1) * 4;
        state.comboTimer = nextMult > 1 ? phase.comboDecay * 0.75 : 0;
        pushEvent(state, 'combo_decay', { multiplier: state.multiplier });
      }
    }

    updateSpawners(state, stepDt);
    updatePlayer(state, input, stepDt);
    updatePickups(state, stepDt);
    updateHazards(state, stepDt);

    // Sample score timeline every 2s for post-match sparkline
    state.timers.timelineSample += stepDt;
    if (state.timers.timelineSample >= 2.0) {
      state.timers.timelineSample -= 2.0;
      state.telemetry.scoreTimeline.push({
        t: Math.round(state.elapsed),
        score: state.score,
        mult: state.multiplier
      });
    }

    if (state.elapsed >= MATCH_DURATION) {
      state.finished = true;
      state.remaining = 0;
      state.telemetry.scoreTimeline.push({
        t: 60,
        score: state.score,
        mult: state.multiplier
      });
      pushEvent(state, 'match_finish', { score: state.score });
    }

    return state;
  }

  // Leaderboard helpers (safe in both browser localStorage and headless Node)
  function sortAndTrimLeaderboard(entries) {
    return entries
      .slice()
      .sort(function (a, b) {
        if (b.score !== a.score) return b.score - a.score;
        return (b.nearMisses || 0) - (a.nearMisses || 0);
      })
      .slice(0, 10);
  }

  function loadLeaderboard(storage) {
    const store = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
    if (!store) return sortAndTrimLeaderboard(DEFAULT_LEADERBOARD);
    try {
      const raw = store.getItem(LEADERBOARD_KEY);
      if (!raw) {
        const seeded = sortAndTrimLeaderboard(DEFAULT_LEADERBOARD);
        store.setItem(LEADERBOARD_KEY, JSON.stringify(seeded));
        return seeded;
      }
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed) || parsed.length === 0) {
        return sortAndTrimLeaderboard(DEFAULT_LEADERBOARD);
      }
      return sortAndTrimLeaderboard(parsed);
    } catch (_) {
      return sortAndTrimLeaderboard(DEFAULT_LEADERBOARD);
    }
  }

  function recordLeaderboardScore(entry, storage) {
    const store = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
    const list = loadLeaderboard(store);
    const clean = {
      handle: sanitizeHandle(entry.handle),
      score: Math.max(0, Math.round(Number(entry.score) || 0)),
      rank: String(entry.rank || 'B'),
      archetype: String(entry.archetype || 'Sky Tactician'),
      maxMult: Math.max(1, Math.round(Number(entry.maxMult) || 1)),
      nearMisses: Math.max(0, Math.round(Number(entry.nearMisses) || 0)),
      date: entry.date || new Date().toISOString().slice(0, 10),
      isLatest: true
    };
    const next = list.map(function (item) {
      return Object.assign({}, item, { isLatest: false });
    });
    next.push(clean);
    const sorted = sortAndTrimLeaderboard(next);
    const placement = sorted.findIndex(function (item) { return item.isLatest; }) + 1;
    if (store) {
      try {
        store.setItem(LEADERBOARD_KEY, JSON.stringify(sorted.map(function (item) {
          const copy = Object.assign({}, item);
          delete copy.isLatest;
          return copy;
        })));
      } catch (_) {}
    }
    return { leaderboard: sorted, placement: placement > 0 ? placement : null };
  }

  function resetLeaderboard(storage) {
    const store = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
    const seeded = sortAndTrimLeaderboard(DEFAULT_LEADERBOARD);
    if (store) {
      try {
        store.setItem(LEADERBOARD_KEY, JSON.stringify(seeded));
      } catch (_) {}
    }
    return seeded;
  }

  // Built-in AI Pilot (powers Booth Mode Live Attract Demo & Monte-Carlo Balance Simulator)
  function createBotController(skill, seed) {
    const profiles = {
      novice: {
        speedScale: 0.64,
        reactionInterval: 0.30,
        aimNoise: 64,
        dangerWeight: 0.45,
        safeBand: 72,
        telegraphReact: 0.25,
        chainPriority: 0.70,
        shieldPriority: 0.85,
        overdriveDelay: 6.0
      },
      intermediate: {
        speedScale: 0.82,
        reactionInterval: 0.14,
        aimNoise: 24,
        dangerWeight: 1.15,
        safeBand: 84,
        telegraphReact: 0.34,
        chainPriority: 1.55,
        shieldPriority: 1.4,
        overdriveDelay: 2.0
      },
      pro: {
        speedScale: 1.0,
        reactionInterval: 0.035,
        aimNoise: 3,
        dangerWeight: 1.55,
        safeBand: 68,
        telegraphReact: 0.24,
        chainPriority: 2.75,
        shieldPriority: 2.1,
        overdriveDelay: 0.12
      }
    };
    const cfg = profiles[skill] || profiles.intermediate;
    const rng = createRng((seed || 1337) ^ 0x51a7);
    let decisionTimer = 0;
    let readySince = -1;
    let cachedTarget = { x: WORLD_W * 0.5, y: WORLD_H * 0.5 };

    return function decide(state, dt) {
      decisionTimer -= dt;
      let fireOverdrive = false;

      if (state.overdriveCharge >= 100 && state.overdriveTimer <= 0) {
        if (readySince < 0) readySince = state.elapsed;
        const waited = state.elapsed - readySince;
        const activeThreats = state.hazards.filter(function (h) { return h.state === 'active'; }).length;
        if (waited >= cfg.overdriveDelay && (skill !== 'pro' || activeThreats >= 1 || state.phaseId === 3 || waited >= 0.75)) {
          fireOverdrive = true;
          readySince = -1;
        }
      } else {
        readySince = -1;
      }

      if (decisionTimer <= 0) {
        decisionTimer = cfg.reactionInterval;
        const p = state.player;

        // 1. Pick highest-value pickup
        let bestTarget = null;
        let bestScore = -Infinity;

        for (let i = 0; i < state.chains.length; i++) {
          const ch = state.chains[i];
          const node = ch.nodes[ch.nextIndex];
          if (!node) continue;
          const d = hypot(node.x - p.x, node.y - p.y) + 36;
          const val = (290 * cfg.chainPriority) / d;
          if (val > bestScore) {
            bestScore = val;
            bestTarget = { x: node.x, y: node.y };
          }
        }

        for (let i = 0; i < state.shields.length; i++) {
          const sh = state.shields[i];
          const d = hypot(sh.x - p.x, sh.y - p.y) + 40;
          const bonus = p.shield ? 1.05 : 1.75;
          const val = (220 * cfg.shieldPriority * bonus) / d;
          if (val > bestScore) {
            bestScore = val;
            bestTarget = { x: sh.x, y: sh.y };
          }
        }

        for (let i = 0; i < state.orbs.length; i++) {
          const o = state.orbs[i];
          const d = hypot(o.x - p.x, o.y - p.y) + 35;
          const urgency = o.life < 2.0 ? 1.35 : 1.0;
          const val = (145 * urgency) / d;
          if (val > bestScore) {
            bestScore = val;
            bestTarget = { x: o.x, y: o.y };
          }
        }

        // During Overdrive, Pro/Intermediate bots actively clear active mines for +110 bonus
        if (state.overdriveTimer > 0.35 && skill !== 'novice') {
          for (let i = 0; i < state.hazards.length; i++) {
            const h = state.hazards[i];
            if (h.state === 'active' && h.kind === 'mine') {
              const d = hypot(h.x - p.x, h.y - p.y) + 28;
              const val = (skill === 'pro' ? 380 : 250) / d;
              if (val > bestScore) {
                bestScore = val;
                bestTarget = { x: h.x, y: h.y };
              }
            }
          }
        }

        if (!bestTarget) {
          bestTarget = { x: WORLD_W * 0.5, y: WORLD_H * 0.52 };
        }

        // 2. Repulsive hazard avoidance field (skipped when safely in Overdrive)
        let repelX = 0;
        let repelY = 0;
        if (state.overdriveTimer <= 0.15) {
          for (let i = 0; i < state.hazards.length; i++) {
            const h = state.hazards[i];
            const imminent = h.state === 'active' || h.telegraph < cfg.telegraphReact;
            if (!imminent) continue;

            if (h.kind === 'mine') {
              const dx = p.x - h.x;
              const dy = p.y - h.y;
              const d = hypot(dx, dy) || 1;
              const safeR = cfg.safeBand + 14;
              if (d < safeR) {
                const f = Math.pow((safeR - d) / safeR, 1.55) * 410 * cfg.dangerWeight;
                repelX += (dx / d) * f;
                repelY += (dy / d) * f;
              }
            } else {
              const vx = h.x2 - h.x1;
              const vy = h.y2 - h.y1;
              const lenSq = vx * vx + vy * vy || 1;
              const t = clamp(((p.x - h.x1) * vx + (p.y - h.y1) * vy) / lenSq, 0, 1);
              const cx = h.x1 + t * vx;
              const cy = h.y1 + t * vy;
              let dx = p.x - cx;
              let dy = p.y - cy;
              let d = hypot(dx, dy);
              if (d < 1) {
                dx = -vy / Math.sqrt(lenSq);
                dy = vx / Math.sqrt(lenSq);
                d = 1;
              }
              const safeBand = cfg.safeBand;
              if (d < safeBand) {
                const f = Math.pow((safeBand - d) / safeBand, 1.5) * 440 * cfg.dangerWeight;
                repelX += (dx / d) * f;
                repelY += (dy / d) * f;
              }
            }
          }
        }

        const nx = (rng() - 0.5) * 2 * cfg.aimNoise;
        const ny = (rng() - 0.5) * 2 * cfg.aimNoise;

        const repelMag = hypot(repelX, repelY);
        let tx, ty;
        if (repelMag > 95) {
          tx = p.x + repelX + (bestTarget.x - p.x) * 0.28 + nx;
          ty = p.y + repelY + (bestTarget.y - p.y) * 0.28 + ny;
        } else {
          tx = bestTarget.x + repelX * 0.6 + nx;
          ty = bestTarget.y + repelY * 0.6 + ny;
        }

        cachedTarget = {
          x: clamp(tx, ARENA_PAD_X + 24, WORLD_W - ARENA_PAD_X - 24),
          y: clamp(ty, ARENA_PAD_TOP + 24, WORLD_H - ARENA_PAD_BOTTOM - 24)
        };
      }

      return {
        pointerActive: true,
        pointerX: cachedTarget.x,
        pointerY: cachedTarget.y,
        speedScale: cfg.speedScale,
        overdrive: fireOverdrive
      };
    };
  }

  return {
    WORLD_W,
    WORLD_H,
    ARENA_PAD_X,
    ARENA_PAD_TOP,
    ARENA_PAD_BOTTOM,
    FIXED_DT,
    MATCH_DURATION,
    PLAYER_RADIUS,
    NEAR_MISS_MARGIN,
    MAX_MULTIPLIER,
    PHASES,
    DEFAULT_LEADERBOARD,
    LEADERBOARD_KEY,
    createRng,
    clamp,
    distPointToSegment,
    getPhaseForTime,
    sanitizeHandle,
    createMatchState,
    activateOverdrive,
    spawnOrb,
    spawnPrecisionChain,
    spawnShieldPickup,
    spawnPulseLaser,
    spawnSweepBeam,
    spawnVortexMine,
    spawnDualBeamBossPattern,
    stepMatch,
    loadLeaderboard,
    recordLeaderboardScore,
    resetLeaderboard,
    createBotController
  };
});
