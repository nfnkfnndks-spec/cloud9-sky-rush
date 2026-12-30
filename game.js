(function () {
  'use strict';

  const Engine = window.Cloud9Engine;
  const Coach = window.Cloud9AICoach;
  const AudioLib = window.Cloud9Audio;
  const audio = AudioLib.createAudioEngine();

  // DOM References
  const canvas = document.getElementById('arena-canvas');
  const ctx = canvas.getContext('2d');
  const hudEl = document.getElementById('hud');
  const hudScoreEl = document.getElementById('hud-score');
  const hudMultEl = document.getElementById('hud-mult');
  const hudComboBarEl = document.getElementById('hud-combo-bar');
  const hudTimerEl = document.getElementById('hud-timer');
  const hudTimerPillEl = document.getElementById('hud-timer-pill');
  const hudPhaseBadgeEl = document.getElementById('hud-phase-badge');
  const hudOdBtnEl = document.getElementById('btn-overdrive');
  const hudOdPctEl = document.getElementById('hud-od-pct');
  const hudOdBarEl = document.getElementById('hud-od-bar');
  const hudShieldChipEl = document.getElementById('hud-shield-chip');
  const btnMuteHud = document.getElementById('btn-mute-hud');
  const btnMuteLobby = document.getElementById('btn-mute-lobby');
  const btnExitMatch = document.getElementById('btn-exit-match');

  const phaseToastEl = document.getElementById('phase-toast');
  const phaseToastKicker = document.getElementById('phase-toast-kicker');
  const phaseToastTitle = document.getElementById('phase-toast-title');
  const phaseToastSub = document.getElementById('phase-toast-sub');

  const attractBannerEl = document.getElementById('attract-banner');
  const btnAttractPlay = document.getElementById('btn-attract-play');

  const titleOverlayEl = document.getElementById('title-overlay');
  const handleInputEl = document.getElementById('player-handle');
  const toggleBoothEl = document.getElementById('toggle-booth-mode');
  const btnPlay = document.getElementById('btn-play');
  const btnWatchDemo = document.getElementById('btn-watch-demo');
  const btnResetBooth = document.getElementById('btn-reset-booth');
  const leaderboardListEl = document.getElementById('leaderboard-list');

  const resultsOverlayEl = document.getElementById('results-overlay');
  const resHandleEl = document.getElementById('res-handle');
  const resScoreEl = document.getElementById('res-score');
  const resPlacementEl = document.getElementById('res-placement');
  const resRankBoxEl = document.getElementById('res-rank-box');
  const resRankEl = document.getElementById('res-rank');
  const resArchetypeBannerEl = document.getElementById('res-archetype-banner');
  const resArchetypeBadgeEl = document.getElementById('res-archetype-badge');
  const resArchetypeTitleEl = document.getElementById('res-archetype-title');
  const resArchetypeTagEl = document.getElementById('res-archetype-tag');
  const resPhaseSplitEl = document.getElementById('res-phase-split');
  const resMetricsBarsEl = document.getElementById('res-metrics-bars');
  const resMiniStatsEl = document.getElementById('res-mini-stats');
  const resTipsListEl = document.getElementById('res-tips-list');
  const resSparklineCanvas = document.getElementById('res-sparkline');
  const btnPlayAgain = document.getElementById('btn-play-again');
  const btnDownloadCard = document.getElementById('btn-download-card');
  const btnBackLobby = document.getElementById('btn-back-lobby');

  // Viewport transform (1280x720 logical space mapped cleanly into full viewport)
  const view = { width: 1280, height: 720, scale: 1, offsetX: 0, offsetY: 0, dpr: 1 };

  // App state
  let mode = 'lobby'; // 'lobby' | 'playing' | 'demo' | 'results'
  let boothMode = true;
  let idleSeconds = 0;
  let resetConfirmArm = false;
  let matchState = Engine.createMatchState({ seed: 20270112, handle: 'SKY-PILOT' });
  let demoBot = Engine.createBotController('pro', 7777);
  let lastReport = null;
  let lastPlacement = null;
  let lastCountdownSecond = 11;
  let toastTimer = 0;
  let manualStepping = false;

  // Juice / Visual FX pools
  const particles = [];
  const shockwaves = [];
  const popups = [];
  const trail = [];
  const stars = [];
  let shakeTrauma = 0;
  let bgScroll = 0;

  for (let i = 0; i < 65; i++) {
    stars.push({
      x: Math.random() * Engine.WORLD_W,
      y: Math.random() * Engine.WORLD_H,
      speed: 22 + Math.random() * 68,
      size: 1 + Math.random() * 2.2,
      alpha: 0.18 + Math.random() * 0.45
    });
  }

  // Input state
  const input = {
    up: false,
    down: false,
    left: false,
    right: false,
    pointerActive: false,
    pointerX: Engine.WORLD_W * 0.5,
    pointerY: Engine.WORLD_H * 0.54,
    overdrive: false
  };

  let lastTapTime = 0;

  function resizeCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = Math.max(1, Math.floor(w * dpr));
    canvas.height = Math.max(1, Math.floor(h * dpr));
    view.dpr = dpr;
    view.width = w;
    view.height = h;
    view.scale = Math.min(w / Engine.WORLD_W, h / Engine.WORLD_H);
    view.offsetX = (w - Engine.WORLD_W * view.scale) * 0.5;
    view.offsetY = (h - Engine.WORLD_H * view.scale) * 0.5;
  }

  function clientToWorld(clientX, clientY) {
    return {
      x: Engine.clamp((clientX - view.offsetX) / view.scale, 0, Engine.WORLD_W),
      y: Engine.clamp((clientY - view.offsetY) / view.scale, 0, Engine.WORLD_H)
    };
  }

  function updateMuteButtons() {
    const m = audio.isMuted();
    btnMuteHud.textContent = m ? '🔇' : '🔊';
    btnMuteLobby.textContent = m ? '🔇 SOUND OFF' : '🔊 SOUND ON';
  }

  function toggleMute() {
    audio.setMuted(!audio.isMuted());
    if (!audio.isMuted()) audio.unlock();
    updateMuteButtons();
  }

  function renderLeaderboard(entries) {
    const list = entries || Engine.loadLeaderboard();
    leaderboardListEl.innerHTML = '';
    list.forEach(function (item, idx) {
      const row = document.createElement('div');
      row.className = 'lb-row' + (idx === 0 ? ' top-1' : '') + (item.isLatest ? ' latest' : '');
      row.innerHTML =
        '<span class="lb-pos">#' + (idx + 1) + '</span>' +
        '<span class="lb-handle" title="' + item.archetype + '">' + item.handle + '</span>' +
        '<span class="lb-rank">' + item.rank + '</span>' +
        '<span class="lb-score">' + Number(item.score).toLocaleString('en-US') + '</span>';
      leaderboardListEl.appendChild(row);
    });
  }

  function spawnParticles(x, y, color, count, speedMin, speedMax) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = speedMin + Math.random() * (speedMax - speedMin);
      particles.push({
        x, y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life: 0.35 + Math.random() * 0.35,
        maxLife: 0.7,
        size: 2 + Math.random() * 3.2,
        color
      });
    }
  }

  function spawnShockwave(x, y, color, maxR, width) {
    shockwaves.push({
      x, y, color,
      r: 12,
      maxR: maxR || 90,
      width: width || 3,
      life: 0.38,
      maxLife: 0.38
    });
  }

  function spawnPopup(x, y, text, color, scale) {
    popups.push({
      x, y, text,
      color: color || '#5CE1FF',
      scale: scale || 1,
      vy: -56,
      life: 0.88,
      maxLife: 0.88
    });
  }

  function showPhaseToast(phaseId, name, subtitle) {
    phaseToastKicker.textContent = 'PHASE ' + phaseId;
    phaseToastTitle.textContent = name;
    phaseToastSub.textContent = subtitle;
    phaseToastEl.classList.toggle('phase-3', phaseId === 3);
    phaseToastEl.classList.remove('hidden');
    toastTimer = 2.4;
  }

  function clearFx() {
    particles.length = 0;
    shockwaves.length = 0;
    popups.length = 0;
    trail.length = 0;
    shakeTrauma = 0;
  }

  function startMatch(customSeed) {
    audio.unlock();
    const handle = Engine.sanitizeHandle(handleInputEl.value);
    handleInputEl.value = handle;
    const seed = typeof customSeed === 'number' ? customSeed : ((Date.now() ^ (Math.random() * 0xffffffff)) >>> 0);
    matchState = Engine.createMatchState({ seed, handle });
    mode = 'playing';
    idleSeconds = 0;
    lastCountdownSecond = 11;
    clearFx();

    titleOverlayEl.classList.add('hidden');
    resultsOverlayEl.classList.add('hidden');
    attractBannerEl.classList.add('hidden');
    hudEl.classList.remove('hidden');
    showPhaseToast(1, 'WARMUP', 'Build your combo rhythm · 60s on the clock');
    audio.playPhaseShift(1);
    syncHud();
  }

  function startDemo(skill, customSeed) {
    const seed = typeof customSeed === 'number' ? customSeed : ((Date.now() ^ 0xc909) >>> 0);
    matchState = Engine.createMatchState({ seed, handle: 'C9-AI-DEMO' });
    demoBot = Engine.createBotController(skill || 'pro', seed + 17);
    mode = 'demo';
    idleSeconds = 0;
    lastCountdownSecond = 11;
    clearFx();

    titleOverlayEl.classList.add('hidden');
    resultsOverlayEl.classList.add('hidden');
    hudEl.classList.remove('hidden');
    attractBannerEl.classList.remove('hidden');
    showPhaseToast(1, 'LIVE BOOTH DEMO', 'AI Pilot showcasing 60s Sky Rush arena');
    syncHud();
  }

  function openLobby() {
    mode = 'lobby';
    idleSeconds = 0;
    hudEl.classList.add('hidden');
    phaseToastEl.classList.add('hidden');
    attractBannerEl.classList.add('hidden');
    resultsOverlayEl.classList.add('hidden');
    titleOverlayEl.classList.remove('hidden');
    renderLeaderboard();
  }

  function drawSparkline(timeline, finalScore) {
    const sc = resSparklineCanvas;
    const sctx = sc.getContext('2d');
    const W = sc.width;
    const H = sc.height;
    sctx.clearRect(0, 0, W, H);

    // Phase markers at 20s and 40s
    sctx.strokeStyle = 'rgba(255,255,255,0.14)';
    sctx.setLineDash([4, 4]);
    [1 / 3, 2 / 3].forEach(function (f) {
      sctx.beginPath();
      sctx.moveTo(W * f, 4);
      sctx.lineTo(W * f, H - 4);
      sctx.stroke();
    });
    sctx.setLineDash([]);

    if (!timeline || timeline.length < 2) return;
    const maxS = Math.max(1000, finalScore || 1000);
    sctx.beginPath();
    for (let i = 0; i < timeline.length; i++) {
      const pt = timeline[i];
      const x = (Engine.clamp(pt.t, 0, 60) / 60) * (W - 8) + 4;
      const y = H - 6 - (Engine.clamp(pt.score, 0, maxS) / maxS) * (H - 14);
      if (i === 0) sctx.moveTo(x, y);
      else sctx.lineTo(x, y);
    }
    sctx.strokeStyle = '#00AEEF';
    sctx.lineWidth = 2.6;
    sctx.stroke();

    sctx.lineTo(W - 4, H - 6);
    sctx.lineTo(4, H - 6);
    sctx.closePath();
    const grad = sctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, 'rgba(0, 174, 239, 0.35)');
    grad.addColorStop(1, 'rgba(0, 174, 239, 0.02)');
    sctx.fillStyle = grad;
    sctx.fill();
  }

  function showResults(recordToBoard) {
    mode = 'results';
    idleSeconds = 0;
    hudEl.classList.add('hidden');
    phaseToastEl.classList.add('hidden');
    attractBannerEl.classList.add('hidden');
    titleOverlayEl.classList.add('hidden');
    resultsOverlayEl.classList.remove('hidden');

    const report = Coach.analyzeMatch(matchState);
    lastReport = report;

    let placement = null;
    if (recordToBoard !== false) {
      const res = Engine.recordLeaderboardScore({
        handle: report.handle,
        score: report.score,
        rank: report.rank,
        archetype: report.archetype.title,
        maxMult: report.summary.maxMultiplier,
        nearMisses: report.summary.nearMisses
      });
      placement = res.placement;
      renderLeaderboard(res.leaderboard);
    }
    lastPlacement = placement;

    resHandleEl.textContent = report.handle;
    resScoreEl.textContent = report.score.toLocaleString('en-US');
    resPlacementEl.textContent = placement ? ('#' + placement + ' ON BOOTH BOARD') : 'BOOTH CHALLENGER';
    resRankEl.textContent = report.rank;
    resRankEl.style.color = report.archetype.color;
    resRankBoxEl.style.borderColor = report.archetype.color;

    resArchetypeBannerEl.style.borderColor = report.archetype.color;
    resArchetypeBannerEl.style.background = report.archetype.glow;
    resArchetypeBadgeEl.textContent = report.archetype.badge;
    resArchetypeBadgeEl.style.color = report.archetype.color;
    resArchetypeTitleEl.textContent = report.archetype.title;
    resArchetypeTagEl.textContent = report.archetype.tagline;

    const ps = report.summary.phaseScores;
    resPhaseSplitEl.textContent =
      'P1: ' + ps[0].toLocaleString('en-US') +
      ' · P2: ' + ps[1].toLocaleString('en-US') +
      ' · P3(2x): ' + ps[2].toLocaleString('en-US');

    // Render 5-axis telemetry bars
    const axes = [
      ['Precision', report.metrics.precision, '#00AEEF'],
      ['Clutch Graze', report.metrics.clutch, '#5CE1FF'],
      ['Combo Flow', report.metrics.comboFlow, '#FFD166'],
      ['Overdrive IQ', report.metrics.overdriveIQ, '#FF6B9D'],
      ['Arena Control', report.metrics.arenaControl, '#2EF2A4']
    ];
    resMetricsBarsEl.innerHTML = axes.map(function (a) {
      return (
        '<div>' +
          '<div class="metric-row-top"><span>' + a[0] + '</span><span class="mono" style="color:' + a[2] + '">' + a[1] + '/100</span></div>' +
          '<div class="metric-track"><div class="metric-fill" style="width:' + a[1] + '%;background:' + a[2] + '"></div></div>' +
        '</div>'
      );
    }).join('');

    // Render mini stats
    const s = report.summary;
    const minis = [
      ['PEAK COMBO', 'x' + s.maxMultiplier],
      ['NEAR MISSES', String(s.nearMisses)],
      ['OVERDRIVE', s.overdriveActivations + 'x (' + s.hazardsVaporized + ')'],
      ['CHAINS', s.chainEfficiencyPct + '%'],
      ['AVG REACT', s.avgLatencyMs + 'ms'],
      ['SHIELD/HITS', s.shieldBlocks + '/' + s.hitsTaken]
    ];
    resMiniStatsEl.innerHTML = minis.map(function (m) {
      return '<div class="mini-stat"><div class="mini-stat-k">' + m[0] + '</div><div class="mini-stat-v">' + m[1] + '</div></div>';
    }).join('');

    resTipsListEl.innerHTML = report.tips.map(function (tip) {
      return '<li>' + tip + '</li>';
    }).join('');

    drawSparkline(s.scoreTimeline, report.score);
  }

  function downloadRecapCard() {
    if (!lastReport) return;
    const offscreen = Coach.renderRecapCardCanvas(lastReport, lastPlacement);
    if (!offscreen) return;
    const url = offscreen.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = 'cloud9-sky-rush-' + lastReport.handle.toLowerCase() + '-' + lastReport.score + '.png';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  function processMatchEvents(events, silent) {
    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      if (ev.type === 'orb') {
        spawnParticles(ev.x, ev.y, '#00AEEF', 12, 70, 220);
        spawnShockwave(ev.x, ev.y, '#5CE1FF', 46, 2.2);
        if (!silent) audio.playOrb(ev.multiplier);
      } else if (ev.type === 'chain_node') {
        spawnParticles(ev.x, ev.y, '#FFD166', 14, 80, 240);
        spawnShockwave(ev.x, ev.y, '#FFD166', 54, 2.5);
        if (!silent) audio.playChainNode(ev.index, ev.multiplier);
      } else if (ev.type === 'chain_complete') {
        spawnParticles(ev.x, ev.y, '#FFD166', 28, 120, 340);
        spawnShockwave(ev.x, ev.y, '#FFD166', 135, 4);
        shakeTrauma = Math.min(1, shakeTrauma + 0.25);
        if (!silent) audio.playChainComplete();
      } else if (ev.type === 'near_miss') {
        spawnParticles(ev.x, ev.y, '#5CE1FF', 16, 110, 270);
        spawnShockwave(ev.x, ev.y, '#FFFFFF', 62, 2.4);
        if (!silent) audio.playNearMiss();
      } else if (ev.type === 'overdrive_start') {
        spawnParticles(ev.x, ev.y, '#FFD166', 34, 140, 380);
        spawnShockwave(ev.x, ev.y, '#FFD166', 210, 5);
        shakeTrauma = Math.min(1, shakeTrauma + 0.45);
        if (!silent) audio.playOverdrive();
      } else if (ev.type === 'overdrive_clear') {
        spawnParticles(ev.x, ev.y, '#FFD166', 22, 120, 310);
        spawnShockwave(ev.x, ev.y, '#00AEEF', 110, 3.5);
        shakeTrauma = Math.min(1, shakeTrauma + 0.22);
        if (!silent) audio.playOverdriveClear();
      } else if (ev.type === 'shield_pickup') {
        spawnParticles(ev.x, ev.y, '#2EF2A4', 20, 90, 250);
        spawnShockwave(ev.x, ev.y, '#2EF2A4', 86, 3);
        if (!silent) audio.playShieldPickup();
      } else if (ev.type === 'shield_block') {
        spawnParticles(ev.x, ev.y, '#2EF2A4', 28, 120, 320);
        spawnShockwave(ev.x, ev.y, '#2EF2A4', 120, 4);
        spawnPopup(ev.x, ev.y - 22, 'SHIELD BLOCK!', '#2EF2A4', 1.15);
        shakeTrauma = Math.min(1, shakeTrauma + 0.42);
        if (!silent) audio.playShieldBlock();
      } else if (ev.type === 'hit') {
        spawnParticles(ev.x, ev.y, '#FF3366', 30, 120, 340);
        spawnShockwave(ev.x, ev.y, '#FF3366', 125, 4);
        spawnPopup(ev.x, ev.y - 20, '-' + ev.penalty + ' HIT!', '#FF3366', 1.15);
        shakeTrauma = Math.min(1, shakeTrauma + 0.65);
        if (!silent) audio.playHit();
      } else if (ev.type === 'phase_shift') {
        showPhaseToast(ev.phaseId, ev.name, ev.subtitle);
        shakeTrauma = Math.min(1, shakeTrauma + 0.35);
        if (!silent) audio.playPhaseShift(ev.phaseId);
      } else if (ev.type === 'score') {
        const isBig = ev.source === 'chain_complete' || ev.source === 'overdrive_start' || ev.source === 'overdrive_clear';
        const color = ev.source === 'near_miss' ? '#FFFFFF'
          : (ev.source === 'shield' || ev.source === 'shield_overcharge' ? '#2EF2A4'
          : (isBig ? '#FFD166' : '#5CE1FF'));
        const txt = ev.label.endsWith('+') ? (ev.label + ev.points) : ev.label;
        spawnPopup(ev.x, ev.y - 14, txt, color, isBig ? 1.2 : 0.95);
      }
    }
  }

  function syncHud() {
    const s = matchState;
    const phase = Engine.getPhaseForTime(s.elapsed);

    hudScoreEl.textContent = Math.round(s.score).toLocaleString('en-US');
    hudMultEl.textContent = 'x' + s.multiplier;
    hudMultEl.classList.toggle('hot', s.multiplier >= 6);

    const comboPct = s.multiplier > 1
      ? Math.round((s.comboTimer / phase.comboDecay) * 100)
      : Math.round(((s.streak % 4) / 4) * 100);
    hudComboBarEl.style.width = Engine.clamp(comboPct, 0, 100) + '%';

    hudTimerEl.textContent = s.remaining.toFixed(1) + 's';
    hudTimerPillEl.classList.toggle('urgent', s.remaining <= 10 && s.remaining > 0);
    hudPhaseBadgeEl.textContent = 'PHASE ' + phase.id + ' · ' + phase.name + (phase.id === 3 ? ' 2X' : '');
    hudPhaseBadgeEl.classList.toggle('phase-3', phase.id === 3);

    if (s.overdriveTimer > 0) {
      const pct = Math.round((s.overdriveTimer / 2.4) * 100);
      hudOdPctEl.textContent = 'ACTIVE';
      hudOdBarEl.style.width = pct + '%';
      hudOdBtnEl.classList.remove('ready');
      hudOdBtnEl.classList.add('active');
    } else {
      const pct = Math.floor(s.overdriveCharge);
      hudOdPctEl.textContent = pct >= 100 ? 'READY [SPACE]' : (pct + '%');
      hudOdBarEl.style.width = pct + '%';
      hudOdBtnEl.classList.toggle('ready', pct >= 100);
      hudOdBtnEl.classList.remove('active');
    }

    hudShieldChipEl.classList.toggle('shield-on', s.player.shield);
    hudShieldChipEl.classList.toggle('shield-off', !s.player.shield);
  }

  function stepSimulation(dt) {
    bgScroll += dt * (mode === 'playing' || mode === 'demo' ? (50 + matchState.phaseId * 38) : 32);

    // Update ambient stars
    const starSpeedMult = (mode === 'playing' || mode === 'demo') ? (0.8 + matchState.phaseId * 0.55) : 0.6;
    for (let i = 0; i < stars.length; i++) {
      const st = stars[i];
      st.y += st.speed * starSpeedMult * dt;
      if (st.y > Engine.WORLD_H + 10) {
        st.y = -10;
        st.x = Math.random() * Engine.WORLD_W;
      }
    }

    if (toastTimer > 0) {
      toastTimer -= dt;
      if (toastTimer <= 0) phaseToastEl.classList.add('hidden');
    }

    if (mode === 'lobby' || mode === 'results') {
      if (boothMode) {
        idleSeconds += dt;
        if (idleSeconds >= 15) {
          startDemo('pro');
        }
      }
      return;
    }

    let stepInput;
    if (mode === 'demo') {
      stepInput = demoBot(matchState, dt);
    } else {
      stepInput = {
        up: input.up,
        down: input.down,
        left: input.left,
        right: input.right,
        pointerActive: input.pointerActive,
        pointerX: input.pointerX,
        pointerY: input.pointerY,
        overdrive: input.overdrive
      };
      input.overdrive = false;
    }

    Engine.stepMatch(matchState, stepInput, dt);
    processMatchEvents(matchState.events, mode === 'demo');

    // Countdown audio ticks during final 10s of live match
    if (mode === 'playing' && matchState.remaining <= 10 && matchState.remaining > 0) {
      const sec = Math.ceil(matchState.remaining);
      if (sec < lastCountdownSecond) {
        lastCountdownSecond = sec;
        audio.playCountdownTick(false);
      }
    }

    // Player plasma ribbon trail
    trail.push({
      x: matchState.player.x,
      y: matchState.player.y,
      overdrive: matchState.overdriveTimer > 0,
      life: 0.28
    });
    if (trail.length > 26) trail.shift();

    // Update FX pools
    for (let i = trail.length - 1; i >= 0; i--) {
      trail[i].life -= dt;
      if (trail[i].life <= 0) trail.splice(i, 1);
    }
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= Math.max(0, 1 - dt * 3.8);
      pt.vy *= Math.max(0, 1 - dt * 3.8);
      pt.life -= dt;
      if (pt.life <= 0) particles.splice(i, 1);
    }
    for (let i = shockwaves.length - 1; i >= 0; i--) {
      const sw = shockwaves[i];
      sw.life -= dt;
      const t = 1 - sw.life / sw.maxLife;
      sw.r = 12 + (sw.maxR - 12) * (1 - Math.pow(1 - t, 3));
      if (sw.life <= 0) shockwaves.splice(i, 1);
    }
    for (let i = popups.length - 1; i >= 0; i--) {
      const pop = popups[i];
      pop.y += pop.vy * dt;
      pop.life -= dt;
      if (pop.life <= 0) popups.splice(i, 1);
    }

    shakeTrauma = Math.max(0, shakeTrauma - dt * 1.9);
    syncHud();

    if (matchState.finished) {
      if (mode === 'demo') {
        // Loop seamlessly in Booth Attract Mode
        startDemo('pro');
      } else {
        audio.playCountdownTick(true);
        showResults(true);
      }
    }
  }

  // ===== Crisp Procedural Vector Canvas Renderer =====
  function renderArena() {
    const W = Engine.WORLD_W;
    const H = Engine.WORLD_H;

    ctx.save();
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);

    // Outer deep backdrop
    ctx.fillStyle = '#050914';
    ctx.fillRect(0, 0, view.width, view.height);

    // Apply letterboxed world transform + damped screen shake
    const shakeMag = shakeTrauma * shakeTrauma * 13;
    const sx = shakeMag > 0.1 ? (Math.random() - 0.5) * 2 * shakeMag : 0;
    const sy = shakeMag > 0.1 ? (Math.random() - 0.5) * 2 * shakeMag : 0;
    ctx.translate(view.offsetX + sx * view.scale, view.offsetY + sy * view.scale);
    ctx.scale(view.scale, view.scale);

    // Radial stadium sky glow (shifts warmer/gold in Phase 3 Limit Break)
    const isP3 = (mode === 'playing' || mode === 'demo') && matchState.phaseId === 3;
    const isOD = (mode === 'playing' || mode === 'demo') && matchState.overdriveTimer > 0;
    const bgGrad = ctx.createRadialGradient(W * 0.5, H * 0.45, 40, W * 0.5, H * 0.5, W * 0.72);
    bgGrad.addColorStop(0, isOD ? '#102C52' : (isP3 ? '#141B3E' : '#0B1D3B'));
    bgGrad.addColorStop(1, '#060B18');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Moving altitude grid
    const gridGap = 64;
    const shiftY = bgScroll % gridGap;
    ctx.strokeStyle = isOD ? 'rgba(255, 209, 102, 0.11)' : (isP3 ? 'rgba(0, 174, 239, 0.12)' : 'rgba(0, 174, 239, 0.075)');
    ctx.lineWidth = 1;
    for (let x = Engine.ARENA_PAD_X; x <= W - Engine.ARENA_PAD_X; x += gridGap) {
      ctx.beginPath(); ctx.moveTo(x, Engine.ARENA_PAD_TOP); ctx.lineTo(x, H - Engine.ARENA_PAD_BOTTOM); ctx.stroke();
    }
    for (let y = Engine.ARENA_PAD_TOP + shiftY; y <= H - Engine.ARENA_PAD_BOTTOM; y += gridGap) {
      ctx.beginPath(); ctx.moveTo(Engine.ARENA_PAD_X, y); ctx.lineTo(W - Engine.ARENA_PAD_X, y); ctx.stroke();
    }

    // Parallax stratospheric particles
    for (let i = 0; i < stars.length; i++) {
      const st = stars[i];
      ctx.fillStyle = isOD ? 'rgba(255, 224, 130, ' + st.alpha + ')' : 'rgba(92, 225, 255, ' + st.alpha + ')';
      ctx.fillRect(st.x, st.y, st.size, st.size * 2.2);
    }

    // Center subtle esports arena watermark emblem (100% original geometric rings)
    ctx.save();
    ctx.translate(W * 0.5, H * 0.53);
    ctx.strokeStyle = isP3 ? 'rgba(255, 209, 102, 0.08)' : 'rgba(0, 174, 239, 0.075)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, 165, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([12, 10]);
    ctx.beginPath(); ctx.arc(0, 0, 225, bgScroll * 0.002, bgScroll * 0.002 + Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // Arena playfield frame
    const fx = Engine.ARENA_PAD_X;
    const fy = Engine.ARENA_PAD_TOP;
    const fw = W - Engine.ARENA_PAD_X * 2;
    const fh = H - Engine.ARENA_PAD_TOP - Engine.ARENA_PAD_BOTTOM;
    ctx.strokeStyle = isOD ? 'rgba(255, 209, 102, 0.72)' : (isP3 ? 'rgba(255, 209, 102, 0.42)' : 'rgba(0, 174, 239, 0.42)');
    ctx.lineWidth = 2.5;
    ctx.strokeRect(fx, fy, fw, fh);

    // Corner brackets
    const bLen = 22;
    ctx.strokeStyle = isOD ? '#FFD166' : '#5CE1FF';
    ctx.lineWidth = 3.5;
    [
      [fx, fy, 1, 1],
      [fx + fw, fy, -1, 1],
      [fx, fy + fh, 1, -1],
      [fx + fw, fy + fh, -1, -1]
    ].forEach(function (c) {
      ctx.beginPath();
      ctx.moveTo(c[0], c[1] + c[3] * bLen);
      ctx.lineTo(c[0], c[1]);
      ctx.lineTo(c[0] + c[2] * bLen, c[1]);
      ctx.stroke();
    });

    if (mode !== 'playing' && mode !== 'demo') {
      ctx.restore();
      return;
    }

    const s = matchState;

    // 1. Precision Chains
    for (let i = 0; i < s.chains.length; i++) {
      const ch = s.chains[i];
      // Connecting sky guide lines
      ctx.save();
      ctx.strokeStyle = 'rgba(92, 225, 255, 0.35)';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      let started = false;
      for (let j = ch.nextIndex; j < ch.nodes.length; j++) {
        const n = ch.nodes[j];
        if (!started) { ctx.moveTo(n.x, n.y); started = true; }
        else ctx.lineTo(n.x, n.y);
      }
      ctx.stroke();
      ctx.setLineDash([]);

      for (let j = ch.nextIndex; j < ch.nodes.length; j++) {
        const n = ch.nodes[j];
        const isNext = j === ch.nextIndex;
        const pulse = isNext ? (1 + Math.sin(s.elapsed * 12) * 0.14) : 1;
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.radius * pulse, 0, Math.PI * 2);
        ctx.fillStyle = isNext ? 'rgba(255, 209, 102, 0.28)' : 'rgba(0, 174, 239, 0.14)';
        ctx.fill();
        ctx.lineWidth = isNext ? 3 : 2;
        ctx.strokeStyle = isNext ? '#FFD166' : '#5CE1FF';
        ctx.stroke();

        ctx.fillStyle = isNext ? '#FFFFFF' : '#9BD8F8';
        ctx.font = '800 13px "Cascadia Code", Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(j + 1), n.x, n.y + 0.5);
      }
      ctx.restore();
    }

    // 2. Cloud Orbs
    for (let i = 0; i < s.orbs.length; i++) {
      const o = s.orbs[i];
      const glowR = o.radius + 9 + Math.sin(o.pulse) * 3;
      const g = ctx.createRadialGradient(o.x, o.y, 2, o.x, o.y, glowR);
      g.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
      g.addColorStop(0.45, 'rgba(0, 174, 239, 0.85)');
      g.addColorStop(1, 'rgba(0, 174, 239, 0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(o.x, o.y, glowR, 0, Math.PI * 2); ctx.fill();

      ctx.strokeStyle = '#99ECFF';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(o.x, o.y, o.radius * 0.78, 0, Math.PI * 2); ctx.stroke();
    }

    // 3. Aegis Shield Pickups
    for (let i = 0; i < s.shields.length; i++) {
      const sh = s.shields[i];
      ctx.save();
      ctx.translate(sh.x, sh.y);
      ctx.rotate(sh.pulse * 0.35);
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        const rx = Math.cos(a) * sh.radius;
        const ry = Math.sin(a) * sh.radius;
        if (k === 0) ctx.moveTo(rx, ry);
        else ctx.lineTo(rx, ry);
      }
      ctx.closePath();
      ctx.fillStyle = 'rgba(46, 242, 164, 0.28)';
      ctx.fill();
      ctx.strokeStyle = '#2EF2A4';
      ctx.lineWidth = 2.8;
      ctx.stroke();
      ctx.restore();
    }

    // 4. Hazards (Pulse Lasers, Sweep Beams, Boss Beams, Vortex Mines)
    for (let i = 0; i < s.hazards.length; i++) {
      const h = s.hazards[i];
      if (h.kind === 'mine') {
        ctx.save();
        ctx.translate(h.x, h.y);
        if (h.state === 'telegraph') {
          const prog = 1 - h.telegraph / h.maxTelegraph;
          ctx.strokeStyle = 'rgba(255, 51, 102, 0.75)';
          ctx.lineWidth = 2;
          ctx.setLineDash([5, 5]);
          ctx.beginPath(); ctx.arc(0, 0, h.radius + (1 - prog) * 24, 0, Math.PI * 2); ctx.stroke();
          ctx.setLineDash([]);
        } else {
          // Near-miss graze hint ring
          ctx.strokeStyle = h.nearMissed ? 'rgba(92, 225, 255, 0.35)' : 'rgba(255, 51, 102, 0.22)';
          ctx.lineWidth = 1.2;
          ctx.beginPath(); ctx.arc(0, 0, h.radius + Engine.NEAR_MISS_MARGIN, 0, Math.PI * 2); ctx.stroke();

          ctx.rotate(h.spin);
          ctx.fillStyle = 'rgba(255, 51, 102, 0.28)';
          ctx.beginPath(); ctx.arc(0, 0, h.radius + 5, 0, Math.PI * 2); ctx.fill();

          ctx.strokeStyle = '#FF3366';
          ctx.fillStyle = '#3B081B';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          for (let k = 0; k < 8; k++) {
            const a = (k / 8) * Math.PI * 2;
            const r = k % 2 === 0 ? h.radius + 3 : h.radius * 0.58;
            if (k === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
            else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#FF99B2';
          ctx.beginPath(); ctx.arc(0, 0, 5, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
      } else {
        // Linear beams (laser, sweep, boss_beam)
        ctx.save();
        ctx.lineCap = 'round';
        if (h.state === 'telegraph') {
          const prog = 1 - h.telegraph / h.maxTelegraph;
          ctx.strokeStyle = 'rgba(255, 51, 102, ' + (0.25 + prog * 0.55) + ')';
          ctx.lineWidth = 2 + prog * 4;
          ctx.setLineDash([14, 10]);
          ctx.beginPath(); ctx.moveTo(h.x1, h.y1); ctx.lineTo(h.x2, h.y2); ctx.stroke();
          ctx.setLineDash([]);
        } else {
          const isBoss = h.kind === 'boss_beam';
          ctx.strokeStyle = isBoss ? 'rgba(255, 51, 102, 0.35)' : 'rgba(255, 51, 102, 0.28)';
          ctx.lineWidth = h.halfWidth * 2 + 12;
          ctx.beginPath(); ctx.moveTo(h.x1, h.y1); ctx.lineTo(h.x2, h.y2); ctx.stroke();

          ctx.strokeStyle = isBoss ? '#FF2A6D' : '#FF3366';
          ctx.lineWidth = h.halfWidth * 1.45;
          ctx.beginPath(); ctx.moveTo(h.x1, h.y1); ctx.lineTo(h.x2, h.y2); ctx.stroke();

          ctx.strokeStyle = '#FFD4E1';
          ctx.lineWidth = 4;
          ctx.beginPath(); ctx.moveTo(h.x1, h.y1); ctx.lineTo(h.x2, h.y2); ctx.stroke();
        }
        ctx.restore();
      }
    }

    // 5. Shockwaves & Ribbon Trail
    for (let i = 0; i < shockwaves.length; i++) {
      const sw = shockwaves[i];
      ctx.save();
      ctx.globalAlpha = Math.max(0, sw.life / sw.maxLife);
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = sw.width;
      ctx.beginPath(); ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }

    for (let i = 1; i < trail.length; i++) {
      const prev = trail[i - 1];
      const curr = trail[i];
      const alpha = (i / trail.length) * 0.65;
      ctx.strokeStyle = curr.overdrive
        ? 'rgba(255, 209, 102, ' + alpha + ')'
        : 'rgba(0, 174, 239, ' + alpha + ')';
      ctx.lineWidth = (i / trail.length) * (curr.overdrive ? 14 : 9);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(prev.x, prev.y);
      ctx.lineTo(curr.x, curr.y);
      ctx.stroke();
    }

    // 6. Sky Core Player Craft
    const p = s.player;
    ctx.save();
    ctx.translate(p.x, p.y);

    // Overdrive magnet aura
    if (isOD) {
      ctx.strokeStyle = 'rgba(255, 209, 102, 0.35)';
      ctx.lineWidth = 2;
      ctx.setLineDash([10, 8]);
      ctx.beginPath(); ctx.arc(0, 0, 56 + Math.sin(s.elapsed * 20) * 5, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
    }

    // Combo multiplier precision ring
    if (s.multiplier > 1) {
      ctx.strokeStyle = s.multiplier >= 6 ? 'rgba(255, 209, 102, 0.75)' : 'rgba(92, 225, 255, 0.6)';
      ctx.lineWidth = 2.2;
      const arcSpan = (s.multiplier / Engine.MAX_MULTIPLIER) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(0, 0, p.radius + 10, s.elapsed * 3, s.elapsed * 3 + arcSpan);
      ctx.stroke();
    }

    // Shield hex shell
    if (p.shield) {
      ctx.strokeStyle = '#2EF2A4';
      ctx.fillStyle = 'rgba(46, 242, 164, 0.14)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2 + s.elapsed * 1.4;
        const rx = Math.cos(a) * (p.radius + 14);
        const ry = Math.sin(a) * (p.radius + 14);
        if (k === 0) ctx.moveTo(rx, ry);
        else ctx.lineTo(rx, ry);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Flicker during brief hit invuln
    const visible = p.hitInvuln <= 0 || Math.floor(s.elapsed * 24) % 2 === 0;
    if (visible) {
      ctx.rotate(p.angle);
      // Outer plasma glow
      const coreGlow = ctx.createRadialGradient(0, 0, 2, 0, 0, 28);
      coreGlow.addColorStop(0, isOD ? 'rgba(255, 232, 145, 0.9)' : 'rgba(92, 225, 255, 0.85)');
      coreGlow.addColorStop(1, 'rgba(0, 174, 239, 0)');
      ctx.fillStyle = coreGlow;
      ctx.beginPath(); ctx.arc(0, 0, 28, 0, Math.PI * 2); ctx.fill();

      // Sleek procedural vector chevron craft
      ctx.fillStyle = isOD ? '#FFD166' : '#00AEEF';
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(20, 0);
      ctx.lineTo(-13, -13);
      ctx.lineTo(-7, 0);
      ctx.lineTo(-13, 13);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Bright core gem
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath(); ctx.arc(2, 0, 4.5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();

    // 7. Particles & Floating Score Popups
    for (let i = 0; i < particles.length; i++) {
      const pt = particles[i];
      ctx.save();
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    for (let i = 0; i < popups.length; i++) {
      const pop = popups[i];
      ctx.save();
      ctx.globalAlpha = Math.max(0, pop.life / pop.maxLife);
      ctx.font = '900 ' + Math.round(16 * pop.scale) + 'px "Cascadia Code", Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#040B18';
      ctx.fillText(pop.text, pop.x + 1.5, pop.y + 1.5);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
      ctx.restore();
    }

    ctx.restore();
  }

  // ===== Event Bindings =====
  window.addEventListener('resize', resizeCanvas);

  window.addEventListener('keydown', function (e) {
    idleSeconds = 0;
    if (mode === 'demo') {
      e.preventDefault();
      startMatch();
      return;
    }
    if (document.activeElement === handleInputEl) {
      if (e.key === 'Enter' && mode === 'lobby') startMatch();
      return;
    }
    if (e.code === 'KeyW' || e.code === 'ArrowUp') { input.up = true; input.pointerActive = false; }
    if (e.code === 'KeyS' || e.code === 'ArrowDown') { input.down = true; input.pointerActive = false; }
    if (e.code === 'KeyA' || e.code === 'ArrowLeft') { input.left = true; input.pointerActive = false; }
    if (e.code === 'KeyD' || e.code === 'ArrowRight') { input.right = true; input.pointerActive = false; }
    if (e.code === 'Space' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      if (mode === 'playing') {
        e.preventDefault();
        input.overdrive = true;
      }
    }
    if (e.code === 'KeyM') toggleMute();
  });

  window.addEventListener('keyup', function (e) {
    if (e.code === 'KeyW' || e.code === 'ArrowUp') input.up = false;
    if (e.code === 'KeyS' || e.code === 'ArrowDown') input.down = false;
    if (e.code === 'KeyA' || e.code === 'ArrowLeft') input.left = false;
    if (e.code === 'KeyD' || e.code === 'ArrowRight') input.right = false;
  });

  canvas.addEventListener('pointermove', function (e) {
    idleSeconds = 0;
    if (mode !== 'playing') return;
    const wpt = clientToWorld(e.clientX, e.clientY);
    input.pointerActive = true;
    input.pointerX = wpt.x;
    input.pointerY = e.pointerType === 'touch' ? Math.max(Engine.ARENA_PAD_TOP + 20, wpt.y - 34) : wpt.y;
  });

  canvas.addEventListener('pointerdown', function (e) {
    idleSeconds = 0;
    audio.unlock();
    if (mode === 'demo') {
      startMatch();
      return;
    }
    if (mode !== 'playing') return;
    if (e.button === 2) {
      input.overdrive = true;
      return;
    }
    const wpt = clientToWorld(e.clientX, e.clientY);
    input.pointerActive = true;
    input.pointerX = wpt.x;
    input.pointerY = e.pointerType === 'touch' ? Math.max(Engine.ARENA_PAD_TOP + 20, wpt.y - 34) : wpt.y;

    const now = performance.now();
    if (now - lastTapTime < 280) {
      input.overdrive = true;
    }
    lastTapTime = now;
  });

  canvas.addEventListener('contextmenu', function (e) {
    if (mode === 'playing') e.preventDefault();
  });

  hudOdBtnEl.addEventListener('click', function () {
    audio.unlock();
    if (mode === 'playing') input.overdrive = true;
  });

  btnPlay.addEventListener('click', function () { startMatch(); });
  btnWatchDemo.addEventListener('click', function () { startDemo('pro'); });
  btnAttractPlay.addEventListener('click', function () { startMatch(); });
  btnPlayAgain.addEventListener('click', function () { startMatch(); });
  btnBackLobby.addEventListener('click', openLobby);
  btnExitMatch.addEventListener('click', openLobby);
  btnDownloadCard.addEventListener('click', downloadRecapCard);
  btnMuteHud.addEventListener('click', toggleMute);
  btnMuteLobby.addEventListener('click', toggleMute);

  toggleBoothEl.addEventListener('change', function () {
    boothMode = toggleBoothEl.checked;
    idleSeconds = 0;
  });

  btnResetBooth.addEventListener('click', function () {
    if (!resetConfirmArm) {
      resetConfirmArm = true;
      btnResetBooth.textContent = 'CONFIRM RESET?';
      setTimeout(function () {
        resetConfirmArm = false;
        btnResetBooth.textContent = 'RESET BOOTH';
      }, 3200);
      return;
    }
    resetConfirmArm = false;
    btnResetBooth.textContent = 'RESET BOOTH';
    renderLeaderboard(Engine.resetLeaderboard());
  });

  // Main Fixed-Timestep Loop
  let lastFrameTs = performance.now();
  let accumulator = 0;

  function loop(ts) {
    const rawDt = Math.min(0.05, Math.max(0, (ts - lastFrameTs) / 1000));
    lastFrameTs = ts;

    if (!manualStepping) {
      accumulator += rawDt;
      while (accumulator >= Engine.FIXED_DT) {
        stepSimulation(Engine.FIXED_DT);
        accumulator -= Engine.FIXED_DT;
      }
      renderArena();
    }
    requestAnimationFrame(loop);
  }

  // QA & deterministic capture hook
  window.__SKY_RUSH__ = {
    getMode: function () { return mode; },
    getState: function () { return matchState; },
    getLastReport: function () { return lastReport; },
    setManualStepping: function (flag) { manualStepping = Boolean(flag); },
    startMatch: startMatch,
    startDemo: startDemo,
    openLobby: openLobby,
    showResults: showResults,
    stepAndRender: function (frames) {
      const n = frames || 1;
      for (let i = 0; i < n; i++) stepSimulation(Engine.FIXED_DT);
      renderArena();
    }
  };

  // Boot
  resizeCanvas();
  updateMuteButtons();
  renderLeaderboard();
  requestAnimationFrame(loop);
})();
