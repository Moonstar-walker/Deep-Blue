import { clamp } from './math.js';

const STEMS = ['base', 'phase2', 'lastspell'];
const hz = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.ready = false;
    this.muted = false;
    this.volume = 0.85;
    this.bgmVol = 0.62;
    this.sfxVol = 0.85;
    this.layerTargets = { base: 1, phase2: 0, lastspell: 0 };
    this.layerGains = {};
    this.bgmDuck = 1;
    this.bgmOk = false;
    this._last = {};
    this.initPromise = null;
  }

  init() {
    if (this.initPromise) return this.initPromise;
    this.initPromise = this._init().catch((e) => {
      console.warn('[audio] init failed', e);
      this.ready = false;
    });
    return this.initPromise;
  }

  async _init() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) throw new Error('WebAudio not supported');
    this.ctx = new AC({ latencyHint: 'interactive' });
    const ctx = this.ctx;
    this.comp = ctx.createDynamicsCompressor();
    this.comp.threshold.value = -9;
    this.comp.knee.value = 12;
    this.comp.ratio.value = 4;
    this.comp.attack.value = 0.004;
    this.comp.release.value = 0.18;
    this.master = ctx.createGain();
    this.master.gain.value = this.volume;
    this.master.connect(this.comp).connect(ctx.destination);
    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = this.sfxVol;
    this.sfxBus.connect(this.master);
    this.bgmBus = ctx.createGain();
    this.bgmBus.gain.value = this.bgmVol;
    this.bgmBus.connect(this.master);
    // reusable noise buffer
    const len = Math.floor(ctx.sampleRate * 1.6);
    this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.ready = true;
    if (ctx.state === 'suspended') { try { await ctx.resume(); } catch (e) { /* ignore */ } }
    await this._loadBgm();
  }

  async _loadBgm() {
    const data = window.__BGM_DATA__ || {};
    const buffers = {};
    for (const name of STEMS) {
      try {
        let ab;
        const inline = data[name];
        if (inline) {
          const bin = atob(inline.split(',')[1] || inline);
          const arr = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
          ab = arr.buffer;
        } else {
          const res = await fetch(`/assets/bgm/${name}.ogg`);
          if (!res.ok) throw new Error('http ' + res.status);
          ab = await res.arrayBuffer();
        }
        buffers[name] = await this.ctx.decodeAudioData(ab);
      } catch (e) {
        console.warn('[audio] bgm stem missing:', name, e.message || e);
      }
    }
    if (!buffers.base) { this.bgmOk = false; return; }
    this.bgmBuffers = buffers;
    this.bgmStart = this.ctx.currentTime + 0.08;
    for (const name of STEMS) {
      if (!buffers[name]) continue;
      const src = this.ctx.createBufferSource();
      src.buffer = buffers[name];
      src.loop = true;
      const g = this.ctx.createGain();
      g.gain.value = 0;
      src.connect(g).connect(this.bgmBus);
      src.start(this.bgmStart);
      this.layerGains[name] = g;
    }
    this.bgmOk = true;
    this._applyLayers(0.05);
  }

  _applyLayers(ramp = 0.12) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    for (const name of STEMS) {
      const g = this.layerGains[name];
      if (!g) continue;
      const v = (this.layerTargets[name] || 0) * this.bgmDuck;
      g.gain.setTargetAtTime(v, t, Math.max(0.01, ramp));
    }
  }

  setLayers(targets, ramp = 0.15) {
    Object.assign(this.layerTargets, targets);
    this._applyLayers(ramp);
  }

  setDuck(duck, ramp = 0.2) {
    this.bgmDuck = duck;
    this._applyLayers(ramp);
  }

  setVolume(v) {
    this.volume = clamp(v, 0, 1);
    if (this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.03);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.03);
    return this.muted;
  }

  _ok(name, gap = 0) {
    if (!this.ready || this.ctx.state === 'closed') return false;
    if (gap > 0) {
      const now = this.ctx.currentTime;
      if (now - (this._last[name] || -1) < gap) return false;
      this._last[name] = now;
    }
    return true;
  }

  _env(g, t0, att, peak, dur, rel = 0.02) {
    g.gain.cancelScheduledValues(t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + att);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + Math.max(att + 0.005, dur));
  }

  tone({ f, f2 = null, type = 'square', dur = 0.12, vol = 0.2, att = 0.004, delay = 0, lp = null, hp = null, detune = 0, bus = null }) {
    if (!this.ready) return;
    const ctx = this.ctx, t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, Math.min(20000, f)), t0);
    if (f2) osc.frequency.exponentialRampToValueAtTime(Math.max(20, Math.min(20000, f2)), t0 + dur);
    if (detune) osc.detune.value = detune;
    const g = ctx.createGain();
    this._env(g, t0, att, vol, dur);
    let node = osc;
    if (lp) { const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.setValueAtTime(lp, t0); node.connect(fl); node = fl; }
    if (hp) { const fl = ctx.createBiquadFilter(); fl.type = 'highpass'; fl.frequency.setValueAtTime(hp, t0); node.connect(fl); node = fl; }
    node.connect(g).connect(bus || this.sfxBus);
    osc.start(t0);
    osc.stop(t0 + dur + 0.06);
  }

  noise({ dur = 0.2, vol = 0.2, type = 'bandpass', f = 1200, f2 = null, q = 1, att = 0.004, delay = 0, rate = 1, bus = null }) {
    if (!this.ready) return;
    const ctx = this.ctx, t0 = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    src.playbackRate.value = rate;
    const fl = ctx.createBiquadFilter();
    fl.type = type;
    fl.Q.value = q;
    fl.frequency.setValueAtTime(Math.max(30, f), t0);
    if (f2) fl.frequency.exponentialRampToValueAtTime(Math.max(30, f2), t0 + dur);
    const g = ctx.createGain();
    this._env(g, t0, att, vol, dur);
    src.connect(fl).connect(g).connect(bus || this.sfxBus);
    src.start(t0, Math.random() * 1.0);
    src.stop(t0 + dur + 0.06);
  }

  bell(freq, dur = 0.6, vol = 0.15, delay = 0, bright = 1) {
    const parts = [[1, 1], [2.01, 0.55 * bright], [2.76, 0.42 * bright], [5.4, 0.25 * bright], [8.93, 0.12 * bright]];
    for (const [mul, amp] of parts) {
      this.tone({ f: freq * mul, type: 'sine', dur: dur * (1 - Math.min(0.6, mul * 0.06)), vol: vol * amp, att: 0.003, delay });
    }
  }

  // ---------- SFX library ----------
  uiMove() { if (!this._ok('ui', 0.03)) return; this.tone({ f: 740, f2: 980, type: 'square', dur: 0.05, vol: 0.06, lp: 3000 }); }
  uiConfirm() {
    if (!this._ok('ui', 0.03)) return;
    this.tone({ f: 660, type: 'square', dur: 0.07, vol: 0.1, lp: 4000 });
    this.tone({ f: 990, type: 'square', dur: 0.12, vol: 0.1, lp: 5000, delay: 0.06 });
    this.bell(1320, 0.35, 0.06, 0.06);
  }
  uiBack() { this.tone({ f: 520, f2: 330, type: 'square', dur: 0.09, vol: 0.08, lp: 2500 }); }

  slash(step = 0) {
    if (!this._ok('slash', 0.03)) return;
    const base = step === 2 ? 520 : step === 1 ? 640 : 760;
    this.noise({ dur: 0.13, vol: 0.22, type: 'bandpass', f: base * 3.2, f2: base * 0.8, q: 1.4 });
    this.tone({ f: base, f2: base * 0.42, type: 'triangle', dur: 0.11, vol: 0.16 });
    if (step === 2) { this.tone({ f: 180, f2: 70, type: 'sine', dur: 0.2, vol: 0.22 }); this.bell(1568, 0.3, 0.07, 0.02); }
  }
  hit(heavy = false) {
    if (!this._ok('hit', 0.025)) return;
    this.tone({ f: heavy ? 170 : 230, f2: heavy ? 55 : 90, type: 'square', dur: heavy ? 0.16 : 0.09, vol: heavy ? 0.24 : 0.16, lp: 900 });
    this.noise({ dur: heavy ? 0.14 : 0.07, vol: heavy ? 0.3 : 0.18, type: 'highpass', f: 1800 });
    this.tone({ f: heavy ? 1480 : 1760, type: 'triangle', dur: 0.07, vol: 0.1 });
    if (heavy) this.tone({ f: 90, f2: 40, type: 'sine', dur: 0.26, vol: 0.3 });
  }
  hitImmune() { if (!this._ok('imm', 0.08)) return; this.tone({ f: 880, f2: 620, type: 'triangle', dur: 0.08, vol: 0.07 }); }
  jump() { if (!this._ok('jump', 0.04)) return; this.tone({ f: 330, f2: 660, type: 'triangle', dur: 0.13, vol: 0.14 }); this.noise({ dur: 0.08, vol: 0.06, type: 'highpass', f: 2500 }); }
  doubleJump() {
    if (!this._ok('djump', 0.04)) return;
    this.tone({ f: 520, f2: 1040, type: 'triangle', dur: 0.14, vol: 0.14 });
    this.bell(1568, 0.25, 0.06, 0.02);
  }
  dash() { if (!this._ok('dash', 0.05)) return; this.noise({ dur: 0.2, vol: 0.24, type: 'bandpass', f: 500, f2: 3200, q: 1.2 }); this.tone({ f: 900, f2: 300, type: 'sawtooth', dur: 0.14, vol: 0.06, lp: 2400 }); }
  slide() { if (!this._ok('slide', 0.08)) return; this.noise({ dur: 0.32, vol: 0.18, type: 'lowpass', f: 1800, f2: 320, q: 0.8 }); }
  land() { if (!this._ok('land', 0.05)) return; this.tone({ f: 130, f2: 60, type: 'sine', dur: 0.08, vol: 0.14 }); this.noise({ dur: 0.05, vol: 0.07, type: 'lowpass', f: 700 }); }
  hurt() {
    if (!this._ok('hurt', 0.05)) return;
    this.tone({ f: 420, f2: 110, type: 'sawtooth', dur: 0.26, vol: 0.2, lp: 1600 });
    this.noise({ dur: 0.22, vol: 0.22, type: 'bandpass', f: 900, f2: 240, q: 0.9 });
  }
  perfect() {
    const notes = [84, 88, 91, 96, 100];
    notes.forEach((n, i) => this.bell(hz(n), 0.6, 0.11, i * 0.045, 1.2));
    this.noise({ dur: 0.35, vol: 0.12, type: 'highpass', f: 5200, f2: 9000 });
  }
  graze() { if (!this._ok('graze', 0.05)) return; this.tone({ f: 1568, f2: 2093, type: 'triangle', dur: 0.05, vol: 0.05 }); }
  burst() {
    this.tone({ f: 160, f2: 36, type: 'sine', dur: 0.55, vol: 0.42 });
    this.noise({ dur: 0.45, vol: 0.3, type: 'bandpass', f: 400, f2: 5200, q: 0.9 });
    this.noise({ dur: 0.3, vol: 0.18, type: 'highpass', f: 6000, f2: 2500, delay: 0.08 });
    [74, 81, 86, 90, 93].forEach((n, i) => this.bell(hz(n + 12), 0.7, 0.1, 0.02 + i * 0.035, 1.1));
    this.tone({ f: 330, f2: 660, type: 'sawtooth', dur: 0.3, vol: 0.1, lp: 3000 });
  }
  shoot() { if (!this._ok('shoot', 0.035)) return; this.tone({ f: 980, f2: 620, type: 'sine', dur: 0.07, vol: 0.055 }); }
  tick() { if (!this._ok('tick', 0.05)) return; this.tone({ f: 1900, f2: 1300, type: 'square', dur: 0.025, vol: 0.045, lp: 5000 }); this.noise({ dur: 0.02, vol: 0.04, type: 'highpass', f: 4000 }); }
  laserWarn() { if (!this._ok('lwarn', 0.08)) return; this.tone({ f: 620, f2: 1480, type: 'triangle', dur: 0.5, vol: 0.08 }); this.tone({ f: 930, type: 'square', dur: 0.06, vol: 0.04, lp: 4000, delay: 0.45 }); }
  laserFire() {
    if (!this._ok('lfire', 0.08)) return;
    this.tone({ f: 220, f2: 180, type: 'sawtooth', dur: 0.42, vol: 0.16, lp: 2600 });
    this.tone({ f: 440, f2: 380, type: 'square', dur: 0.42, vol: 0.07, lp: 3200, detune: 12 });
    this.noise({ dur: 0.42, vol: 0.16, type: 'bandpass', f: 2400, q: 0.7 });
  }
  wave() { if (!this._ok('wave', 0.08)) return; this.noise({ dur: 0.3, vol: 0.16, type: 'bandpass', f: 300, f2: 1400, q: 1.0 }); this.tone({ f: 110, f2: 70, type: 'sawtooth', dur: 0.25, vol: 0.1, lp: 700 }); }
  break_() {
    this.noise({ dur: 0.35, vol: 0.34, type: 'highpass', f: 2600 });
    this.tone({ f: 140, f2: 46, type: 'sine', dur: 0.6, vol: 0.4 });
    this.bell(392, 1.1, 0.16, 0.02, 1.3);
    this.bell(587, 0.9, 0.12, 0.08, 1.3);
    this.noise({ dur: 0.5, vol: 0.16, type: 'bandpass', f: 900, f2: 4800, q: 1.0, delay: 0.05 });
  }
  stagger() { this.bell(659, 0.7, 0.12, 0.0, 1.0); this.bell(494, 0.8, 0.1, 0.1, 0.9); }
  styleUp(level = 0) {
    const root = [62, 66, 69, 74, 78][Math.min(4, level)];
    [0, 4, 7, 12].forEach((o, i) => this.tone({ f: hz(root + 12 + o), type: 'square', dur: 0.1, vol: 0.08, lp: 5000, delay: i * 0.045 }));
    this.bell(hz(root + 24), 0.4, 0.07, 0.14);
  }
  purify() {
    this.noise({ dur: 0.6, vol: 0.16, type: 'bandpass', f: 1800, f2: 9000, q: 1.2 });
    for (let i = 0; i < 7; i++) this.bell(hz(86 + [0, 2, 4, 7, 9, 12, 14][i]), 0.5, 0.06, i * 0.045, 1.2);
  }
  phaseTransition() {
    this.tone({ f: 120, f2: 34, type: 'sine', dur: 1.1, vol: 0.42 });
    this.noise({ dur: 1.1, vol: 0.26, type: 'bandpass', f: 300, f2: 6500, q: 0.8, att: 0.4 });
    this.noise({ dur: 0.7, vol: 0.2, type: 'highpass', f: 5000, delay: 0.5 });
    [50, 57, 62, 65, 69, 74].forEach((n, i) => this.tone({ f: hz(n), type: 'sawtooth', dur: 1.3, vol: 0.055, att: 0.25, lp: 2200, delay: 0.15 + i * 0.015 }));
    [74, 78, 81, 86].forEach((n, i) => this.bell(hz(n + 12), 1.1, 0.11, 0.55 + i * 0.07, 1.2));
  }
  clockToll(delay = 0, pitch = 1) {
    const f = 196 * pitch;
    this.tone({ f, type: 'sine', dur: 1.4, vol: 0.26, delay });
    this.tone({ f: f * 2.02, type: 'sine', dur: 1.0, vol: 0.13, delay });
    this.tone({ f: f * 2.74, type: 'sine', dur: 0.7, vol: 0.1, delay, });
    this.tone({ f: f * 0.5, type: 'sine', dur: 1.5, vol: 0.16, delay });
    this.noise({ dur: 0.12, vol: 0.1, type: 'bandpass', f: 1800, q: 2, delay });
  }
  lastSpell() {
    this.clockToll(0.0, 1.0); this.clockToll(0.55, 0.94); this.clockToll(1.1, 0.89);
    this.tone({ f: 110, f2: 30, type: 'sine', dur: 1.6, vol: 0.45, delay: 1.1 });
    this.noise({ dur: 1.6, vol: 0.26, type: 'bandpass', f: 240, f2: 7000, q: 0.8, att: 0.9, delay: 0.2 });
    this.noise({ dur: 0.9, vol: 0.22, type: 'highpass', f: 5000, delay: 1.35 });
  }
  bossDeath() {
    this.tone({ f: 130, f2: 30, type: 'sine', dur: 2.2, vol: 0.45 });
    this.noise({ dur: 1.9, vol: 0.3, type: 'bandpass', f: 4200, f2: 260, q: 0.8 });
    this.noise({ dur: 1.2, vol: 0.18, type: 'highpass', f: 3000, delay: 0.2 });
    [86, 81, 78, 74, 69, 66, 62, 57].forEach((n, i) => this.bell(hz(n), 1.2, 0.1, 0.15 + i * 0.11, 1.2));
    [62, 66, 69, 74, 78, 86].forEach((n, i) => this.tone({ f: hz(n), type: 'triangle', dur: 1.6, vol: 0.08, att: 0.3, delay: 1.1 + i * 0.03 }));
  }
  win() {
    [62, 66, 69, 74, 78, 81, 86].forEach((n, i) => this.bell(hz(n + 12), 1.2, 0.12, i * 0.08, 1.1));
  }
  playerDeath() {
    this.tone({ f: 520, f2: 90, type: 'sawtooth', dur: 0.7, vol: 0.22, lp: 1800 });
    this.noise({ dur: 0.6, vol: 0.2, type: 'bandpass', f: 1600, f2: 180, q: 1 });
  }
  revive() {
    [74, 78, 81, 86, 90, 93].forEach((n, i) => this.bell(hz(n), 0.7, 0.1, i * 0.05, 1.2));
    this.noise({ dur: 0.5, vol: 0.12, type: 'highpass', f: 4000, f2: 9000 });
  }
}