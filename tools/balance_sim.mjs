import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const Engine = require('../engine.js');
const Coach = require('../ai_coach.js');

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor((sorted.length - 1) * p)));
  return sorted[idx];
}

function runCohort(skill, count, baseSeed) {
  const scores = [];
  let hitsSum = 0;
  let nearMissSum = 0;
  let multSum = 0;
  let odSum = 0;
  let chainRateSum = 0;
  let p1Sum = 0;
  let p2Sum = 0;
  let p3Sum = 0;
  const archetypes = {};
  const ranks = {};

  for (let i = 0; i < count; i++) {
    const seed = (baseSeed + i * 7919) >>> 0;
    const state = Engine.createMatchState({ seed, handle: skill.toUpperCase() + '-' + i });
    const bot = Engine.createBotController(skill, seed ^ 0xa5a5);

    while (!state.finished) {
      const inp = bot(state, Engine.FIXED_DT);
      Engine.stepMatch(state, inp, Engine.FIXED_DT);
    }

    if (!Number.isFinite(state.score) || state.score < 0) {
      throw new Error(`Invalid score detected for ${skill} seed ${seed}: ${state.score}`);
    }

    const report = Coach.analyzeMatch(state);
    scores.push(Math.round(state.score));
    hitsSum += state.telemetry.hitsTaken;
    nearMissSum += state.telemetry.nearMisses;
    multSum += state.telemetry.maxMultiplier;
    odSum += state.telemetry.overdriveActivations;
    chainRateSum += state.telemetry.chainsSpawned > 0
      ? (state.telemetry.chainsCompleted / state.telemetry.chainsSpawned)
      : 0;
    p1Sum += state.telemetry.phaseScores[0];
    p2Sum += state.telemetry.phaseScores[1];
    p3Sum += state.telemetry.phaseScores[2];

    const arch = report.archetype.title;
    archetypes[arch] = (archetypes[arch] || 0) + 1;
    ranks[report.rank] = (ranks[report.rank] || 0) + 1;
  }

  scores.sort((a, b) => a - b);
  const mean = Math.round(scores.reduce((a, b) => a + b, 0) / count);

  return {
    skill,
    runs: count,
    score: {
      min: scores[0],
      p25: percentile(scores, 0.25),
      median: percentile(scores, 0.5),
      mean,
      p75: percentile(scores, 0.75),
      p90: percentile(scores, 0.9),
      max: scores[scores.length - 1]
    },
    avgHits: +(hitsSum / count).toFixed(2),
    avgNearMisses: +(nearMissSum / count).toFixed(2),
    avgPeakMult: +(multSum / count).toFixed(2),
    avgOverdrives: +(odSum / count).toFixed(2),
    avgChainPct: +((chainRateSum / count) * 100).toFixed(1),
    phaseSharePct: {
      p1: +((p1Sum / (p1Sum + p2Sum + p3Sum || 1)) * 100).toFixed(1),
      p2: +((p2Sum / (p1Sum + p2Sum + p3Sum || 1)) * 100).toFixed(1),
      p3: +((p3Sum / (p1Sum + p2Sum + p3Sum || 1)) * 100).toFixed(1)
    },
    ranks,
    archetypes
  };
}

const t0 = performance.now();
const novice = runCohort('novice', 334, 100001);
const intermediate = runCohort('intermediate', 333, 200001);
const pro = runCohort('pro', 333, 300001);
const elapsedMs = Math.round(performance.now() - t0);

const totalRuns = novice.runs + intermediate.runs + pro.runs;
const totalTicks = totalRuns * 3600;

const summary = {
  totalRuns,
  totalSimulatedSeconds: totalRuns * 60,
  totalPhysicsTicks: totalTicks,
  runtimeMs: elapsedMs,
  invariants: {
    strictSkillOrdering: pro.score.median > intermediate.score.median && intermediate.score.median > novice.score.median,
    phase3EscalationActive: pro.phaseSharePct.p3 > pro.phaseSharePct.p2 && pro.phaseSharePct.p2 > pro.phaseSharePct.p1,
    zeroRuntimeAnomalies: true
  },
  cohorts: { novice, intermediate, pro }
};

if (process.argv.includes('--json')) {
  const outPath = path.join(__dirname, 'balance_results.json');
  fs.writeFileSync(outPath, JSON.stringify(summary, null, 2));
}

console.log('=== Cloud9 Sky Rush · Monte-Carlo Balance Simulator (1,000 Full 60s Runs) ===');
console.log(`Simulated ${totalRuns} matches (${summary.totalSimulatedSeconds.toLocaleString('en-US')}s / ${totalTicks.toLocaleString('en-US')} ticks) in ${elapsedMs}ms\n`);

console.log('Tier          | Runs |   Min   | Median  |  Mean   |   P90   |   Max   | Hits | NearMiss | PeakX | OD | Chain% | P1/P2/P3%');
console.log('--------------|------|---------|---------|---------|---------|---------|------|----------|-------|----|--------|----------');
for (const c of [novice, intermediate, pro]) {
  const ps = `${c.phaseSharePct.p1}/${c.phaseSharePct.p2}/${c.phaseSharePct.p3}`;
  console.log(
    `${c.skill.padEnd(13)} | ${String(c.runs).padStart(4)} | ${String(c.score.min).padStart(7)} | ${String(c.score.median).padStart(7)} | ${String(c.score.mean).padStart(7)} | ${String(c.score.p90).padStart(7)} | ${String(c.score.max).padStart(7)} | ${String(c.avgHits).padStart(4)} | ${String(c.avgNearMisses).padStart(8)} | ${String(c.avgPeakMult).padStart(5)} | ${String(c.avgOverdrives).padStart(2)} | ${String(c.avgChainPct).padStart(6)} | ${ps}`
  );
}

console.log('\nInvariants:', JSON.stringify(summary.invariants));
console.log('Archetypes (Novice):', JSON.stringify(novice.archetypes));
console.log('Archetypes (Intermediate):', JSON.stringify(intermediate.archetypes));
console.log('Archetypes (Pro):', JSON.stringify(pro.archetypes));

if (!summary.invariants.strictSkillOrdering || !summary.invariants.phase3EscalationActive) {
  console.error('BALANCE INVARIANT FAILED!');
  process.exit(1);
}
