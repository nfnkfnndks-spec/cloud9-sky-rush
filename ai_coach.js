(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.Cloud9AICoach = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  const ARCHETYPES = {
    limitBreaker: {
      id: 'limitBreaker',
      title: 'Unstoppable Limit-Breaker',
      tagline: 'Thrives under Phase 3 pressure with relentless combo mastery.',
      badge: 'APEX',
      color: '#FFD166',
      glow: 'rgba(255, 209, 102, 0.35)'
    },
    overdriveStriker: {
      id: 'overdriveStriker',
      title: 'Overdrive Striker',
      tagline: 'Turns lethal beams and mines into pure Overdrive momentum.',
      badge: 'STRIKER',
      color: '#00AEEF',
      glow: 'rgba(0, 174, 239, 0.35)'
    },
    precisionClutch: {
      id: 'precisionClutch',
      title: 'Precision Clutch',
      tagline: 'Razor-thin near-misses and rapid chain execution.',
      badge: 'CLUTCH',
      color: '#5CE1FF',
      glow: 'rgba(92, 225, 255, 0.35)'
    },
    skyTactician: {
      id: 'skyTactician',
      title: 'Sky Tactician',
      tagline: 'Disciplined arena spacing and methodical score control.',
      badge: 'TACTICIAN',
      color: '#2EF2A4',
      glow: 'rgba(46, 242, 164, 0.35)'
    }
  };

  function computeRank(score) {
    if (score >= 115000) return 'S+';
    if (score >= 95000) return 'S';
    if (score >= 65000) return 'A';
    if (score >= 35000) return 'B';
    return 'C';
  }

  function analyzeMatch(state) {
    const t = state.telemetry;
    const score = Math.round(state.score);
    const rank = computeRank(score);

    const orbRate = t.orbsSpawned > 0 ? t.orbsCollected / t.orbsSpawned : 0;
    const chainRate = t.chainsSpawned > 0 ? t.chainsCompleted / t.chainsSpawned : 0;
    const avgLatencyMs = t.pickupLatencyCount > 0
      ? Math.round(t.pickupLatencySumMs / t.pickupLatencyCount)
      : 2200;

    // 5 normalized 0..100 telemetry axes
    const latencyFactor = clamp(1 - (avgLatencyMs - 650) / 2100, 0, 1);
    const precisionScore = Math.round(clamp((orbRate * 0.48 + chainRate * 0.30 + latencyFactor * 0.22) * 100, 12, 100));

    const nearMissDensity = clamp(t.nearMisses / 16, 0, 1);
    const survivalFactor = clamp(1 - t.hitsTaken * 0.14 + t.shieldBlocks * 0.08, 0.1, 1);
    const clutchScore = Math.round(clamp((nearMissDensity * 0.56 + survivalFactor * 0.44) * 100, 15, 100));

    const comboScore = Math.round(clamp((t.maxMultiplier / 8) * 65 + Math.min(35, t.maxComboStreak * 0.85), 10, 100));

    const odUses = t.overdriveActivations;
    const odWastePenalty = clamp(t.overdriveReadySeconds / 14, 0, 0.55);
    const odRaw = clamp(odUses / 8, 0, 1) * 0.65 + clamp(t.hazardsVaporized / 9, 0, 1) * 0.35 - odWastePenalty * 0.45;
    const overdriveScore = Math.round(clamp(odRaw * 100, 10, 100));

    // Quadrant balance via normalized Shannon entropy
    const totalQ = t.quadrantTime.reduce(function (a, b) { return a + b; }, 0) || 1;
    let entropy = 0;
    for (let i = 0; i < 4; i++) {
      const p = t.quadrantTime[i] / totalQ;
      if (p > 0) entropy -= p * Math.log(p);
    }
    const arenaBalancePct = Math.round(clamp((entropy / Math.log(4)) * 100, 15, 100));

    // Determine signature Esports Archetype (calibrated against 1,000-run Monte-Carlo distribution)
    const p3Share = score > 0 ? t.phaseScores[2] / score : 0;
    let archetype = ARCHETYPES.skyTactician;
    if (score >= 115000 && t.maxMultiplier >= 8 && t.hitsTaken <= 2 && p3Share >= 0.55) {
      archetype = ARCHETYPES.limitBreaker;
    } else if (odUses >= 6 && (t.hazardsVaporized >= 5 || overdriveScore >= clutchScore + 5)) {
      archetype = ARCHETYPES.overdriveStriker;
    } else if (t.nearMisses >= 16 && (t.hitsTaken <= 5 || clutchScore >= overdriveScore)) {
      archetype = ARCHETYPES.precisionClutch;
    } else if (odUses >= 4 && overdriveScore >= 58) {
      archetype = ARCHETYPES.overdriveStriker;
    }

    // Generate 3 concrete, real-telemetry coaching tips
    const tips = [];

    if (t.overdriveReadySeconds >= 4.0) {
      tips.push(
        'Overdrive sat full for ' + t.overdriveReadySeconds.toFixed(1) + 's — trigger Space/Right-Click immediately during Sweep or Dual-Beam waves to farm +110 base clears (up to +1,760 at x8 2x) and freeze combo decay.'
      );
    } else if (odUses < 4) {
      tips.push(
        'You fired Overdrive ' + odUses + 'x in 60s — graze active beams for +14% charge per Near-Miss to unlock 6+ Overdrive bursts per match.'
      );
    } else {
      tips.push(
        'Strong Overdrive tempo (' + odUses + ' activations, ' + t.hazardsVaporized + ' hazards vaporized) — time activations inside Phase 3 Limit Break (40–60s) where clears pay 2x.'
      );
    }

    if (chainRate < 0.70) {
      tips.push(
        'Precision Chain completion was ' + Math.round(chainRate * 100) + '% (' + t.chainsCompleted + '/' + t.chainsSpawned + ') with ' + avgLatencyMs + 'ms avg pickup latency — snap to Node #1 early for the +160 base chain finish.'
      );
    } else if (avgLatencyMs > 1350) {
      tips.push(
        'Avg orb pickup latency was ' + avgLatencyMs + 'ms — pre-position near mid-arena between waves to cut travel distance and sustain x' + Math.min(8, t.maxMultiplier + 1) + ' streaks.'
      );
    } else {
      tips.push(
        'Crisp ' + avgLatencyMs + 'ms pickup reaction and ' + Math.round(chainRate * 100) + '% chain completion — push deeper into Limit Break chains where every node pays 2x points.'
      );
    }

    if (t.hitsTaken >= 3) {
      tips.push(
        'You absorbed ' + t.hitsTaken + ' unshielded hits (each cuts combo streak by 60%) — prioritize emerald Aegis Shield orbs in Sky Surge (20–40s) before entering Phase 3 Dual-Beams.'
      );
    } else if (arenaBalancePct < 75) {
      tips.push(
        'Heat-zone balance was ' + arenaBalancePct + '% — rotate through all 4 sky quadrants so Sweep Beams and Vortex Mines cannot pin you into a corner.'
      );
    } else {
      tips.push(
        'Clean composure (' + t.hitsTaken + ' hits, ' + t.nearMisses + ' near-misses, ' + arenaBalancePct + '% arena balance) — weave closer to active lasers during x8 Limit Break to stack +1,040 Near-Miss grazes.'
      );
    }

    return {
      handle: state.handle,
      score,
      rank,
      archetype,
      metrics: {
        precision: precisionScore,
        clutch: clutchScore,
        comboFlow: comboScore,
        overdriveIQ: overdriveScore,
        arenaControl: arenaBalancePct
      },
      summary: {
        avgLatencyMs,
        orbEfficiencyPct: Math.round(orbRate * 100),
        chainEfficiencyPct: Math.round(chainRate * 100),
        nearMisses: t.nearMisses,
        hitsTaken: t.hitsTaken,
        shieldBlocks: t.shieldBlocks,
        maxMultiplier: t.maxMultiplier,
        maxComboStreak: t.maxComboStreak,
        overdriveActivations: odUses,
        hazardsVaporized: t.hazardsVaporized,
        phaseScores: t.phaseScores.slice(),
        quadrantPct: t.quadrantTime.map(function (v) { return Math.round((v / totalQ) * 100); }),
        scoreTimeline: t.scoreTimeline.slice()
      },
      tips: tips.slice(0, 3)
    };
  }

  // Render a crisp 1200x630 shareable PNG Match Recap Card on an offscreen HTML5 Canvas
  function renderRecapCardCanvas(report, placement, targetCanvas) {
    const W = 1200;
    const H = 630;
    const canvas = targetCanvas || (typeof document !== 'undefined' ? document.createElement('canvas') : null);
    if (!canvas) return null;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    // Deep midnight esports backdrop
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#050914');
    bg.addColorStop(0.55, '#09152D');
    bg.addColorStop(1, '#041226');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Subtle sky-blue telemetry grid
    ctx.strokeStyle = 'rgba(0, 174, 239, 0.08)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= W; x += 48) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
    }
    for (let y = 0; y <= H; y += 48) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }

    // Glowing sky-blue accent orbs
    const rad = ctx.createRadialGradient(240, 140, 10, 240, 140, 340);
    rad.addColorStop(0, 'rgba(0, 174, 239, 0.24)');
    rad.addColorStop(1, 'rgba(0, 174, 239, 0)');
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, W, H);

    // Outer neon border
    ctx.strokeStyle = 'rgba(0, 174, 239, 0.55)';
    ctx.lineWidth = 3;
    ctx.strokeRect(20, 20, W - 40, H - 40);

    // Header band
    ctx.fillStyle = '#00AEEF';
    ctx.font = '700 18px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('CLOUD9 SKY RUSH  ·  60-SECOND ESPORTS BOOTH ARENA', 54, 68);

    ctx.fillStyle = 'rgba(255,255,255,0.62)';
    ctx.font = '600 15px "Cascadia Code", Consolas, monospace';
    const stamp = new Date().toISOString().slice(0, 10);
    ctx.textAlign = 'right';
    ctx.fillText('SKY\'S THE LIMIT BOOTH RECAP · ' + stamp, W - 54, 68);
    ctx.textAlign = 'left';

    // Divider
    ctx.strokeStyle = 'rgba(92, 225, 255, 0.22)';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(54, 86); ctx.lineTo(W - 54, 86); ctx.stroke();

    // Left hero block: Player handle + score + archetype
    ctx.fillStyle = '#94B8D8';
    ctx.font = '700 16px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('PILOT TAG', 54, 126);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 40px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(report.handle, 54, 170);

    // Rank badge box
    ctx.fillStyle = 'rgba(0, 174, 239, 0.16)';
    ctx.strokeStyle = report.archetype.color;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(450, 110, 112, 112, 16);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = report.archetype.color;
    ctx.font = '900 54px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(report.rank, 506, 178);
    ctx.fillStyle = '#CBE7FF';
    ctx.font = '700 13px "Cascadia Code", Consolas, monospace';
    ctx.fillText('RANK', 506, 206);
    ctx.textAlign = 'left';

    // Final score
    ctx.fillStyle = '#00AEEF';
    ctx.font = '900 62px "Cascadia Code", Consolas, monospace';
    ctx.fillText(report.score.toLocaleString('en-US'), 54, 248);

    ctx.fillStyle = '#94B8D8';
    ctx.font = '700 15px "Segoe UI", system-ui, sans-serif';
    const rankStr = placement ? ('BOOTH RANK #' + placement + '  ·  ') : '';
    ctx.fillText(rankStr + 'FINAL 60s ARENA SCORE', 54, 274);

    // Archetype pill
    ctx.fillStyle = report.archetype.glow;
    ctx.strokeStyle = report.archetype.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(54, 298, 508, 76, 12);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = report.archetype.color;
    ctx.font = '800 22px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('★ ' + report.archetype.title.toUpperCase(), 74, 330);
    ctx.fillStyle = '#E2F3FF';
    ctx.font = '500 15px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(report.archetype.tagline, 74, 358);

    // Bottom-left key stats grid (2x3)
    const stats = [
      ['PEAK COMBO', 'x' + report.summary.maxMultiplier + ' (' + report.summary.maxComboStreak + ')'],
      ['NEAR MISSES', String(report.summary.nearMisses)],
      ['OVERDRIVE', report.summary.overdriveActivations + 'x (' + report.summary.hazardsVaporized + ' clears)'],
      ['CHAINS', report.summary.chainEfficiencyPct + '%'],
      ['AVG REACTION', report.summary.avgLatencyMs + ' ms'],
      ['SHIELD / HITS', report.summary.shieldBlocks + ' blk / ' + report.summary.hitsTaken + ' hit']
    ];
    for (let i = 0; i < stats.length; i++) {
      const col = i % 3;
      const row = Math.floor(i / 3);
      const bx = 54 + col * 173;
      const by = 398 + row * 92;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.045)';
      ctx.strokeStyle = 'rgba(92, 225, 255, 0.18)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(bx, by, 162, 78, 10);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#80A9CC';
      ctx.font = '700 12px "Cascadia Code", Consolas, monospace';
      ctx.fillText(stats[i][0], bx + 14, by + 26);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 20px "Cascadia Code", Consolas, monospace';
      ctx.fillText(stats[i][1], bx + 14, by + 57);
    }

    // Right column: AI Telemetry Breakdown bars
    const rx = 610;
    ctx.fillStyle = '#5CE1FF';
    ctx.font = '700 16px "Cascadia Code", Consolas, monospace';
    ctx.fillText('AI TELEMETRY COACH PROFILE', rx, 126);

    const bars = [
      ['PRECISION', report.metrics.precision, '#00AEEF'],
      ['CLUTCH GRAZE', report.metrics.clutch, '#5CE1FF'],
      ['COMBO FLOW', report.metrics.comboFlow, '#FFD166'],
      ['OVERDRIVE IQ', report.metrics.overdriveIQ, '#FF6B9D'],
      ['ARENA CONTROL', report.metrics.arenaControl, '#2EF2A4']
    ];

    for (let i = 0; i < bars.length; i++) {
      const y = 152 + i * 44;
      ctx.fillStyle = '#D3ECFF';
      ctx.font = '700 14px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(bars[i][0], rx, y);

      ctx.textAlign = 'right';
      ctx.fillStyle = bars[i][2];
      ctx.font = '800 15px "Cascadia Code", Consolas, monospace';
      ctx.fillText(bars[i][1] + '/100', W - 54, y);
      ctx.textAlign = 'left';

      // Track
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.beginPath();
      ctx.roundRect(rx, y + 10, 536, 12, 6);
      ctx.fill();

      // Fill
      ctx.fillStyle = bars[i][2];
      ctx.beginPath();
      ctx.roundRect(rx, y + 10, Math.max(12, 536 * (bars[i][1] / 100)), 12, 6);
      ctx.fill();
    }

    // Right-bottom: 60s Score Trajectory Sparkline
    const gx = rx;
    const gy = 398;
    const gw = 536;
    const gh = 170;
    ctx.fillStyle = 'rgba(4, 12, 26, 0.78)';
    ctx.strokeStyle = 'rgba(0, 174, 239, 0.25)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(gx, gy, gw, gh, 12);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#80A9CC';
    ctx.font = '700 12px "Cascadia Code", Consolas, monospace';
    ctx.fillText('60s SCORE TRAJECTORY (WARMUP → SKY SURGE → LIMIT BREAK 2X)', gx + 16, gy + 24);

    // Phase divider lines at 20s and 40s
    const px0 = gx + 18;
    const py0 = gy + 38;
    const pw = gw - 36;
    const ph = gh - 56;
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.setLineDash([4, 4]);
    [1 / 3, 2 / 3].forEach(function (frac) {
      ctx.beginPath();
      ctx.moveTo(px0 + pw * frac, py0);
      ctx.lineTo(px0 + pw * frac, py0 + ph);
      ctx.stroke();
    });
    ctx.setLineDash([]);

    const timeline = report.summary.scoreTimeline;
    const maxS = Math.max(1000, report.score);
    if (timeline && timeline.length > 1) {
      ctx.beginPath();
      for (let i = 0; i < timeline.length; i++) {
        const pt = timeline[i];
        const x = px0 + (clamp(pt.t, 0, 60) / 60) * pw;
        const y = py0 + ph - (clamp(pt.score, 0, maxS) / maxS) * ph;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = '#00AEEF';
      ctx.lineWidth = 3;
      ctx.stroke();

      // Area gradient fill
      ctx.lineTo(px0 + pw, py0 + ph);
      ctx.lineTo(px0, py0 + ph);
      ctx.closePath();
      const fillGrad = ctx.createLinearGradient(0, py0, 0, py0 + ph);
      fillGrad.addColorStop(0, 'rgba(0, 174, 239, 0.34)');
      fillGrad.addColorStop(1, 'rgba(0, 174, 239, 0.02)');
      ctx.fillStyle = fillGrad;
      ctx.fill();
    }

    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.font = '600 11px "Cascadia Code", Consolas, monospace';
    ctx.fillText('0s WARMUP', px0, gy + gh - 8);
    ctx.fillText('20s SURGE', px0 + pw * 0.34, gy + gh - 8);
    ctx.fillStyle = '#FFD166';
    ctx.fillText('40s LIMIT BREAK 2X', px0 + pw * 0.67, gy + gh - 8);

    return canvas;
  }

  return {
    ARCHETYPES,
    computeRank,
    analyzeMatch,
    renderRecapCardCanvas
  };
});
