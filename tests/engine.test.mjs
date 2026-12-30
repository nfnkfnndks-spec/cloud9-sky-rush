import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Engine = require('../engine.js');
const Coach = require('../ai_coach.js');
const AudioLib = require('../audio.js');

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(k, String(v)); },
    removeItem(k) { map.delete(k); }
  };
}

function runFullBotMatch(skill, seed) {
  const state = Engine.createMatchState({ seed, handle: 'BOT-' + skill.toUpperCase() });
  const bot = Engine.createBotController(skill, seed + 101);
  let ticks = 0;
  while (!state.finished && ticks < 4000) {
    const inp = bot(state, Engine.FIXED_DT);
    Engine.stepMatch(state, inp, Engine.FIXED_DT);
    ticks++;
  }
  return { state, ticks };
}

test('Fixed-timestep determinism produces identical match outcomes for same seed', () => {
  const a = runFullBotMatch('pro', 424242);
  const b = runFullBotMatch('pro', 424242);

  assert.equal(a.ticks, 3600);
  assert.equal(a.state.finished, true);
  assert.equal(a.state.elapsed, Engine.MATCH_DURATION);
  assert.equal(a.state.score, b.state.score);
  assert.equal(a.state.telemetry.orbsCollected, b.state.telemetry.orbsCollected);
  assert.equal(a.state.telemetry.nearMisses, b.state.telemetry.nearMisses);
  assert.equal(a.state.telemetry.hitsTaken, b.state.telemetry.hitsTaken);
  assert.equal(a.state.telemetry.maxMultiplier, b.state.telemetry.maxMultiplier);
});

test('60-second match progresses cleanly across all 3 phases and ends at exactly 60.0s', () => {
  const state = Engine.createMatchState({ seed: 999, handle: 'PHASE-TEST' });
  const phasesSeen = new Set([state.phaseId]);

  for (let i = 0; i < 3600; i++) {
    Engine.stepMatch(state, {}, Engine.FIXED_DT);
    phasesSeen.add(state.phaseId);
  }

  assert.deepEqual([...phasesSeen].sort(), [1, 2, 3]);
  assert.equal(state.finished, true);
  assert.equal(state.remaining, 0);
  assert.equal(Engine.getPhaseForTime(10).scoreBonus, 1);
  assert.equal(Engine.getPhaseForTime(25).scoreBonus, 1);
  assert.equal(Engine.getPhaseForTime(45).scoreBonus, 2);
});

test('Combo multiplier climbs from x1 to x8 on orb streaks and awards 2x points in Phase 3', () => {
  const state = Engine.createMatchState({ seed: 101, handle: 'COMBO-TEST' });
  // Place 30 orbs right on the player and step 1 frame each
  for (let i = 0; i < 30; i++) {
    state.orbs.push({
      id: 1000 + i,
      x: state.player.x,
      y: state.player.y,
      radius: 14,
      spawnedAt: state.elapsed,
      life: 5,
      maxLife: 5,
      pulse: 0
    });
    state.telemetry.orbsSpawned += 1;
    Engine.stepMatch(state, {}, Engine.FIXED_DT);
  }

  assert.equal(state.multiplier, 8);
  assert.equal(state.telemetry.maxMultiplier, 8);
  assert.ok(state.score > 3500, 'Expected substantial combo score, got ' + state.score);

  // Verify Phase 3 doubles orb points (base 35 * mult 8 * phaseBonus 2 = 560)
  state.tick = 45 * 60;
  state.elapsed = 45;
  state.phaseId = 3;
  const before = state.score;
  state.orbs.push({
    id: 9999,
    x: state.player.x,
    y: state.player.y,
    radius: 14,
    spawnedAt: state.elapsed,
    life: 5,
    maxLife: 5,
    pulse: 0
  });
  Engine.stepMatch(state, {}, Engine.FIXED_DT);
  assert.equal(state.score - before, 560);
});

test('Near-miss detection triggers once per active hazard and charges Overdrive', () => {
  const state = Engine.createMatchState({ seed: 202, handle: 'GRAZE-TEST' });
  state.hazards = [];
  state.overdriveCharge = 20;

  // Active Vortex Mine positioned inside NEAR_MISS_MARGIN but outside collision radius
  const p = state.player;
  const mineRadius = 18;
  const safeGap = 16; // > 0 and <= NEAR_MISS_MARGIN (34)
  state.hazards.push({
    id: 500,
    kind: 'mine',
    x: p.x + p.radius + mineRadius + safeGap,
    y: p.y,
    vx: 0,
    vy: 0,
    radius: mineRadius,
    telegraph: 0,
    maxTelegraph: 0.78,
    activeTime: 5,
    maxActiveTime: 5,
    state: 'active',
    spin: 0,
    nearMissed: false,
    vaporized: false
  });

  Engine.stepMatch(state, {}, Engine.FIXED_DT);
  assert.equal(state.telemetry.nearMisses, 1);
  assert.equal(state.telemetry.hitsTaken, 0);
  assert.ok(state.overdriveCharge >= 34, 'Overdrive should charge by +14% on near-miss');

  // Stepping again beside the same mine must NOT double-trigger near-miss
  Engine.stepMatch(state, {}, Engine.FIXED_DT);
  assert.equal(state.telemetry.nearMisses, 1);
});

test('Overdrive grants invulnerability, vaporizes colliding hazards for +110 base, and expires cleanly', () => {
  const state = Engine.createMatchState({ seed: 303, handle: 'OD-TEST' });
  state.overdriveCharge = 100;
  const activated = Engine.activateOverdrive(state);
  assert.equal(activated, true);
  assert.equal(state.overdriveCharge, 0);
  assert.ok(state.overdriveTimer > 2.0);

  // Place active mine directly overlapping player during Overdrive
  const scoreBefore = state.score;
  state.hazards.push({
    id: 601,
    kind: 'mine',
    x: state.player.x,
    y: state.player.y,
    vx: 0,
    vy: 0,
    radius: 18,
    telegraph: 0,
    maxTelegraph: 0.78,
    activeTime: 5,
    maxActiveTime: 5,
    state: 'active',
    spin: 0,
    nearMissed: false,
    vaporized: false
  });

  Engine.stepMatch(state, {}, Engine.FIXED_DT);
  assert.equal(state.telemetry.hitsTaken, 0, 'Must take zero hits during Overdrive');
  assert.equal(state.telemetry.hazardsVaporized, 1);
  assert.ok(state.score >= scoreBefore + 110, 'Should award Overdrive Clear points');

  // Advance past 2.4s duration and confirm Overdrive expires
  for (let i = 0; i < 160; i++) {
    Engine.stepMatch(state, {}, Engine.FIXED_DT);
  }
  assert.equal(state.overdriveTimer, 0);
});

test('Aegis Shield absorbs an unshielded hit and protects combo multiplier', () => {
  const state = Engine.createMatchState({ seed: 404, handle: 'SHIELD-TEST' });
  state.player.shield = true;
  state.streak = 16;
  state.multiplier = 5;
  state.comboTimer = 4.0;

  state.hazards.push({
    id: 701,
    kind: 'mine',
    x: state.player.x,
    y: state.player.y,
    vx: 0,
    vy: 0,
    radius: 18,
    telegraph: 0,
    maxTelegraph: 0.78,
    activeTime: 5,
    maxActiveTime: 5,
    state: 'active',
    spin: 0,
    nearMissed: false,
    vaporized: false
  });

  Engine.stepMatch(state, {}, Engine.FIXED_DT);
  assert.equal(state.player.shield, false);
  assert.equal(state.telemetry.shieldBlocks, 1);
  assert.equal(state.telemetry.hitsTaken, 0);
  assert.equal(state.multiplier, 5, 'Shield block must preserve combo multiplier');
});

test('Leaderboard sorts top-10, persists cleanly, and resets to Booth defaults', () => {
  const storage = createMemoryStorage();
  const initial = Engine.loadLeaderboard(storage);
  assert.equal(initial.length, Engine.DEFAULT_LEADERBOARD.length);

  const res = Engine.recordLeaderboardScore({
    handle: 'champ 01!!',
    score: 145000,
    rank: 'S+',
    archetype: 'Unstoppable Limit-Breaker',
    maxMult: 8,
    nearMisses: 22
  }, storage);

  assert.equal(res.placement, 1);
  assert.equal(res.leaderboard[0].handle, 'CHAMP01');
  assert.equal(res.leaderboard[0].score, 145000);
  assert.ok(res.leaderboard.length <= 10);

  const afterReset = Engine.resetLeaderboard(storage);
  assert.equal(afterReset.length, Engine.DEFAULT_LEADERBOARD.length);
  assert.notEqual(afterReset[0].handle, 'CHAMP01');
});

test('AI Telemetry Coach produces valid archetype, bounded metrics, and 3 data-backed tips', () => {
  const { state } = runFullBotMatch('pro', 7777);
  const report = Coach.analyzeMatch(state);

  assert.ok(['S+', 'S', 'A', 'B', 'C'].includes(report.rank));
  assert.ok(report.archetype && report.archetype.title.length > 0);
  assert.equal(report.tips.length, 3);
  for (const val of Object.values(report.metrics)) {
    assert.ok(val >= 0 && val <= 100, 'Metric out of 0..100 range: ' + val);
  }
  assert.ok(report.summary.scoreTimeline.length >= 25);

  // Audio module initializes cleanly without browser DOM
  const audio = AudioLib.createAudioEngine();
  assert.equal(audio.isMuted(), false);
  audio.playOrb(4);
  audio.playOverdrive();
});

test('Skill separation invariant: Pro bot outperforms Intermediate which outperforms Novice', () => {
  const avg = (skill) => {
    let sum = 0;
    for (let s = 1; s <= 12; s++) {
      sum += runFullBotMatch(skill, 5000 + s * 37).state.score;
    }
    return sum / 12;
  };
  const noviceAvg = avg('novice');
  const interAvg = avg('intermediate');
  const proAvg = avg('pro');

  assert.ok(interAvg > noviceAvg * 1.3, `Expected intermediate (${interAvg}) >> novice (${noviceAvg})`);
  assert.ok(proAvg > interAvg * 1.15, `Expected pro (${proAvg}) > intermediate (${interAvg})`);
});
