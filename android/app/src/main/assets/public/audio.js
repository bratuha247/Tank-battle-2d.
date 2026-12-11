/**
 * audio.js — 100% offline Web Audio API procedural sound & music engine.
 * Works immediately without external audio downloads; supports optional
 * custom sound overrides in www/assets/sounds/ if desired.
 */

class AudioEngine {
  constructor() {
    this.ctx = null;
    this.soundEnabled = true;
    this.musicEnabled = true;
    this.vibrationEnabled = true;
    this.musicTimer = null;
    this.musicStep = 0;
    this.engineGain = null;
    this.engineOsc = null;
    this.initialized = false;
    this.unlocked = false;
  }

  unlockByGesture() {
    this.unlocked = true;
    this.ensureContext();
  }

  ensureContext() {
    if (typeof window === 'undefined' || !this.unlocked) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    this.initialized = true;
    return this.ctx;
  }

  applySettings(settings) {
    this.soundEnabled = settings?.sound !== false;
    this.musicEnabled = settings?.music !== false;
    this.vibrationEnabled = settings?.vibration !== false;
    if (!this.musicEnabled) {
      this.stopMusic();
    }
    if (!this.soundEnabled && this.engineGain && this.ctx) {
      this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
    }
  }

  vibrate(pattern) {
    if (!this.vibrationEnabled || typeof navigator === 'undefined') return;
    try {
      if (typeof navigator.vibrate === 'function') {
        navigator.vibrate(pattern);
      }
    } catch {
      // Ignore on unsupported platforms
    }
  }

  playTone({
    freq = 440,
    endFreq = freq,
    duration = 0.12,
    type = 'sine',
    volume = 0.2,
    attack = 0.005,
  }) {
    if (!this.soundEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(25, freq), now);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(25, endFreq), now + duration);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playNoise({ duration = 0.2, filterFreq = 800, filterType = 'lowpass', volume = 0.25 }) {
    if (!this.soundEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const sampleRate = ctx.sampleRate;
    const length = Math.max(1, Math.floor(sampleRate * duration));
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, ctx.currentTime);

    const gain = ctx.createGain();
    const now = ctx.currentTime;
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  playCannon(pitchScale = 1) {
    const jitter = 0.94 + Math.random() * 0.12;
    this.playTone({
      freq: 170 * pitchScale * jitter,
      endFreq: 42,
      duration: 0.2,
      type: 'triangle',
      volume: 0.28,
    });
    this.playNoise({ duration: 0.14, filterFreq: 950, volume: 0.22 });
  }

  playMachineGun() {
    const jitter = 0.92 + Math.random() * 0.16;
    this.playTone({
      freq: 360 * jitter,
      endFreq: 110,
      duration: 0.055,
      type: 'square',
      volume: 0.09,
    });
    this.playNoise({ duration: 0.045, filterFreq: 2100, volume: 0.08 });
  }

  playRocket() {
    this.playTone({
      freq: 260,
      endFreq: 680,
      duration: 0.22,
      type: 'sawtooth',
      volume: 0.14,
    });
    this.playNoise({ duration: 0.22, filterFreq: 1400, volume: 0.15 });
  }

  playEmp() {
    this.playTone({
      freq: 920,
      endFreq: 110,
      duration: 0.36,
      type: 'sawtooth',
      volume: 0.2,
    });
    this.playTone({
      freq: 460,
      endFreq: 980,
      duration: 0.28,
      type: 'sine',
      volume: 0.16,
    });
  }

  playMinePlace() {
    this.playTone({ freq: 240, endFreq: 340, duration: 0.09, type: 'square', volume: 0.12 });
  }

  playExplosion(intensity = 1) {
    const dur = Math.min(0.55, 0.24 + intensity * 0.16);
    this.playTone({
      freq: 95,
      endFreq: 28,
      duration: dur,
      type: 'sawtooth',
      volume: Math.min(0.32, 0.22 * intensity),
    });
    this.playNoise({
      duration: dur,
      filterFreq: 550 + intensity * 200,
      volume: Math.min(0.35, 0.24 * intensity),
    });
    if (intensity >= 1.1) {
      this.vibrate([25, 20, 40]);
    }
  }

  playHitMetal() {
    const jitter = 0.9 + Math.random() * 0.2;
    this.playTone({
      freq: 780 * jitter,
      endFreq: 290,
      duration: 0.08,
      type: 'square',
      volume: 0.1,
    });
  }

  playShieldHit() {
    this.playTone({
      freq: 620,
      endFreq: 1120,
      duration: 0.1,
      type: 'sine',
      volume: 0.14,
    });
  }

  playReloadClick() {
    this.playTone({ freq: 520, endFreq: 640, duration: 0.045, type: 'triangle', volume: 0.09 });
  }

  playUiClick() {
    this.playTone({ freq: 540, endFreq: 720, duration: 0.05, type: 'triangle', volume: 0.12 });
  }

  playPickup() {
    this.playTone({ freq: 520, endFreq: 780, duration: 0.09, type: 'sine', volume: 0.16 });
    setTimeout(() => {
      this.playTone({ freq: 780, endFreq: 1040, duration: 0.11, type: 'sine', volume: 0.14 });
    }, 55);
  }

  playBossWarning() {
    [0, 180, 360].forEach((delay) => {
      setTimeout(() => {
        this.playTone({ freq: 220, endFreq: 140, duration: 0.14, type: 'sawtooth', volume: 0.18 });
      }, delay);
    });
  }

  playVictory() {
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((n, idx) => {
      setTimeout(() => {
        this.playTone({ freq: n, endFreq: n * 1.02, duration: 0.22, type: 'triangle', volume: 0.18 });
      }, idx * 95);
    });
  }

  playDefeat() {
    const notes = [330, 277, 220, 146];
    notes.forEach((n, idx) => {
      setTimeout(() => {
        this.playTone({ freq: n, endFreq: n * 0.9, duration: 0.24, type: 'sawtooth', volume: 0.16 });
      }, idx * 120);
    });
  }

  setEngineRumble(active, speedRatio = 0) {
    if (!this.soundEnabled || !active) {
      if (this.engineGain && this.ctx) {
        this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.06);
      }
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx) return;

    if (!this.engineOsc) {
      this.engineOsc = ctx.createOscillator();
      this.engineOsc.type = 'sawtooth';
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 110;
      this.engineGain = ctx.createGain();
      this.engineGain.gain.value = 0;
      this.engineOsc.connect(filter);
      filter.connect(this.engineGain);
      this.engineGain.connect(ctx.destination);
      this.engineOsc.start();
    }

    const freq = 38 + Math.min(1, Math.max(0, speedRatio)) * 28;
    const vol = 0.02 + Math.min(1, Math.max(0, speedRatio)) * 0.025;
    this.engineOsc.frequency.setTargetAtTime(freq, ctx.currentTime, 0.08);
    this.engineGain.gain.setTargetAtTime(vol, ctx.currentTime, 0.08);
  }

  startMusic(mode = 'menu') {
    if (!this.musicEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (this.musicTimer) return;

    const bassPattern =
      mode === 'combat'
        ? [82.41, 82.41, 98.0, 82.41, 110.0, 98.0, 73.42, 82.41]
        : [65.41, 65.41, 73.42, 82.41, 65.41, 98.0, 82.41, 73.42];

    this.musicTimer = setInterval(() => {
      if (!this.musicEnabled) return;
      if (!this.ctx || this.ctx.state !== 'running') return;
      const step = this.musicStep % bassPattern.length;
      const freq = bassPattern[step];
      this.playTone({
        freq,
        endFreq: freq * 0.98,
        duration: 0.22,
        type: 'triangle',
        volume: 0.045,
        attack: 0.015,
      });
      if (step % 2 === 1) {
        this.playNoise({ duration: 0.04, filterFreq: 1800, filterType: 'highpass', volume: 0.02 });
      }
      this.musicStep += 1;
    }, 320);
  }

  stopMusic() {
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    this.setEngineRumble(false, 0);
  }
}

export const audio = new AudioEngine();
