(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.Cloud9Audio = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const MUTE_KEY = 'c9_sky_rush_muted_v1';
  // Ascending C-major pentatonic frequencies for combo chimes (x1 -> x8)
  const PENTATONIC_HZ = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];

  function createAudioEngine() {
    let ctx = null;
    let masterGain = null;
    let muted = false;

    try {
      if (typeof localStorage !== 'undefined') {
        muted = localStorage.getItem(MUTE_KEY) === '1';
      }
    } catch (_) {}

    function ensureContext() {
      if (muted) return null;
      if (typeof window === 'undefined') return null;
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtor) return null;
      if (!ctx) {
        try {
          ctx = new AudioCtor();
          masterGain = ctx.createGain();
          masterGain.gain.value = 0.28;
          masterGain.connect(ctx.destination);
        } catch (_) {
          return null;
        }
      }
      if (ctx.state === 'suspended') {
        ctx.resume().catch(function () {});
      }
      return ctx;
    }

    function unlock() {
      ensureContext();
    }

    function setMuted(nextMuted) {
      muted = Boolean(nextMuted);
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
        }
      } catch (_) {}
      if (masterGain && ctx) {
        masterGain.gain.setTargetAtTime(muted ? 0 : 0.28, ctx.currentTime, 0.02);
      }
      return muted;
    }

    function isMuted() {
      return muted;
    }

    function playTone(opts) {
      const c = ensureContext();
      if (!c || !masterGain) return;
      const now = c.currentTime + (opts.delay || 0);
      const dur = opts.duration || 0.14;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = opts.type || 'sine';
      osc.frequency.setValueAtTime(opts.freq || 440, now);
      if (opts.freqEnd) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(30, opts.freqEnd), now + dur);
      }
      const peak = opts.gain || 0.24;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(peak, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(gain);
      gain.connect(masterGain);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    }

    function playNoiseBurst(duration, highpassHz, gainLevel) {
      const c = ensureContext();
      if (!c || !masterGain) return;
      const frames = Math.max(1, Math.floor(c.sampleRate * duration));
      const buffer = c.createBuffer(1, frames, c.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < frames; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / frames);
      }
      const src = c.createBufferSource();
      src.buffer = buffer;

      const filter = c.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.value = highpassHz || 1400;

      const gain = c.createGain();
      const now = c.currentTime;
      gain.gain.setValueAtTime(gainLevel || 0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(masterGain);
      src.start(now);
    }

    function playOrb(multiplier) {
      const idx = Math.max(0, Math.min(PENTATONIC_HZ.length - 1, (multiplier || 1) - 1));
      const base = PENTATONIC_HZ[idx];
      playTone({ type: 'triangle', freq: base, freqEnd: base * 1.12, duration: 0.13, gain: 0.22 });
      playTone({ type: 'sine', freq: base * 2, duration: 0.10, gain: 0.09, delay: 0.02 });
    }

    function playChainNode(index, multiplier) {
      const idx = Math.min(PENTATONIC_HZ.length - 1, Math.max(0, (index || 0) + Math.floor((multiplier || 1) / 2)));
      const base = PENTATONIC_HZ[idx];
      playTone({ type: 'sine', freq: base, freqEnd: base * 1.18, duration: 0.14, gain: 0.24 });
    }

    function playChainComplete() {
      const chord = [659.25, 830.61, 987.77, 1318.51];
      for (let i = 0; i < chord.length; i++) {
        playTone({ type: 'triangle', freq: chord[i], duration: 0.22, gain: 0.18, delay: i * 0.045 });
      }
    }

    function playNearMiss() {
      playTone({ type: 'sawtooth', freq: 920, freqEnd: 1840, duration: 0.11, gain: 0.11 });
      playNoiseBurst(0.09, 2400, 0.14);
    }

    function playOverdrive() {
      playTone({ type: 'sine', freq: 140, freqEnd: 55, duration: 0.36, gain: 0.36 });
      playTone({ type: 'sawtooth', freq: 260, freqEnd: 1046, duration: 0.32, gain: 0.14, delay: 0.03 });
      playNoiseBurst(0.28, 900, 0.18);
      playTone({ type: 'triangle', freq: 523.25, duration: 0.35, gain: 0.16, delay: 0.08 });
      playTone({ type: 'triangle', freq: 783.99, duration: 0.35, gain: 0.15, delay: 0.12 });
    }

    function playOverdriveClear() {
      playTone({ type: 'square', freq: 620, freqEnd: 1240, duration: 0.12, gain: 0.12 });
    }

    function playShieldPickup() {
      playTone({ type: 'sine', freq: 587.33, freqEnd: 880, duration: 0.18, gain: 0.22 });
      playTone({ type: 'triangle', freq: 1174.66, duration: 0.20, gain: 0.14, delay: 0.06 });
    }

    function playShieldBlock() {
      playTone({ type: 'triangle', freq: 740, freqEnd: 370, duration: 0.22, gain: 0.26 });
      playNoiseBurst(0.12, 1800, 0.12);
    }

    function playHit() {
      playTone({ type: 'sawtooth', freq: 190, freqEnd: 62, duration: 0.24, gain: 0.28 });
      playNoiseBurst(0.16, 650, 0.20);
    }

    function playPhaseShift(phaseId) {
      const notes = phaseId === 3 ? [440, 554.37, 659.25, 880] : [392, 493.88, 587.33];
      for (let i = 0; i < notes.length; i++) {
        playTone({ type: 'triangle', freq: notes[i], duration: 0.24, gain: 0.18, delay: i * 0.065 });
      }
    }

    function playCountdownTick(isFinal) {
      if (isFinal) {
        [523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) {
          playTone({ type: 'triangle', freq: f, duration: 0.32, gain: 0.20, delay: i * 0.06 });
        });
      } else {
        playTone({ type: 'sine', freq: 980, freqEnd: 740, duration: 0.06, gain: 0.12 });
      }
    }

    return {
      unlock,
      setMuted,
      isMuted,
      playOrb,
      playChainNode,
      playChainComplete,
      playNearMiss,
      playOverdrive,
      playOverdriveClear,
      playShieldPickup,
      playShieldBlock,
      playHit,
      playPhaseShift,
      playCountdownTick
    };
  }

  return { createAudioEngine, PENTATONIC_HZ };
});
