/* =========================================================================
 *  Web Audio 纯合成动态声景：可触发淡入 + 昼夜和弦 + 环境风 / 鸟鸣 / 虫鸣 + 事件音效
 * ========================================================================= */

export class GameAudio {
  ctx: AudioContext | null = null;
  master: GainNode | null = null;
  musicBus: GainNode | null = null; sfxBus: GainNode | null = null;
  padDay: GainNode | null = null; padNight: GainNode | null = null;
  windGain: GainNode | null = null; windFilter: BiquadFilterNode | null = null;
  started = false; muted = false;
  private chirpT = 2; private cricketT = 1; private windT = 0; private nightFactor = 0;
  private intensity = 0; private drumT = 0;
  private noiseBuf: AudioBuffer | null = null;

  initOnGesture() {
    if (this.started) { this.ctx?.resume?.(); return; }
    try {
      const AC = (window as any).AudioContext || (window as any).webkitAudioContext;
      if (!AC) return;
      const ctx: AudioContext = new AC();
      this.ctx = ctx; this.started = true;
      const master = ctx.createGain(); master.gain.value = 0.0001; master.connect(ctx.destination);
      this.master = master;
      master.gain.setValueAtTime(0.0001, ctx.currentTime);
      master.gain.exponentialRampToValueAtTime(this.muted ? 0.0001 : 0.9, ctx.currentTime + 2.8);
      const musicBus = ctx.createGain(); musicBus.gain.value = 0.55; musicBus.connect(master); this.musicBus = musicBus;
      const sfxBus = ctx.createGain(); sfxBus.gain.value = 0.9; sfxBus.connect(master); this.sfxBus = sfxBus;
      // 白噪声缓冲
      const len = ctx.sampleRate * 2; const buf = ctx.createBuffer(1, len, ctx.sampleRate); const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;
      // 环境风声
      const wind = ctx.createBufferSource(); wind.buffer = buf; wind.loop = true;
      const wf = ctx.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 520; wf.Q.value = 0.6;
      const wg = ctx.createGain(); wg.gain.value = 0.035;
      wind.connect(wf); wf.connect(wg); wg.connect(master); wind.start();
      this.windGain = wg; this.windFilter = wf;
      // 昼夜和弦垫
      this.padDay = this.makePad([146.83, 220.0, 293.66, 329.63, 440.0], 0.055);
      this.padNight = this.makePad([110.0, 164.81, 196.0, 261.63, 329.63], 0.0001);
      // 初始休止
    } catch (e) { /* 忽略音频初始化失败 */ }
  }
  private makePad(freqs: number[], gain: number): GainNode | null {
    const ctx = this.ctx!; const bus = ctx.createGain(); bus.gain.value = gain; bus.connect(this.musicBus!);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 760; lp.Q.value = 0.4; lp.connect(bus);
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07; const lg = ctx.createGain(); lg.gain.value = 220; lfo.connect(lg); lg.connect(lp.frequency); lfo.start();
    freqs.forEach((f, i) => {
      const o = ctx.createOscillator(); o.type = i % 2 === 0 ? 'triangle' : 'sine'; o.frequency.value = f * (1 + (i % 2 ? 0.002 : -0.002));
      const g = ctx.createGain(); g.gain.value = 0.22 - i * 0.025;
      o.connect(g); g.connect(lp); o.start();
    });
    return bus;
  }
  setMuted(m: boolean) {
    this.muted = m; if (this.master && this.ctx) { this.master.gain.cancelScheduledValues(this.ctx.currentTime); this.master.gain.setTargetAtTime(m ? 0.0001 : 0.9, this.ctx.currentTime, 0.3); }
  }
  setNight(nf: number) {
    this.nightFactor = nf; if (!this.ctx || !this.padDay || !this.padNight) return;
    const t = this.ctx.currentTime;
    this.padDay.gain.setTargetAtTime(0.055 * (1 - nf) + 0.0001, t, 0.8);
    this.padNight.gain.setTargetAtTime(0.0001 + 0.062 * nf, t, 0.8);
  }
  setIntensity(v: number) { this.intensity = Math.max(0, Math.min(1, v)); }
  play(name: string) {
    const ctx = this.ctx; if (!ctx || !this.sfxBus || ctx.state === 'suspended') return;
    const t = ctx.currentTime;
    const tone = (freq: number, dur: number, type: OscillatorType, vol: number, slideTo?: number, delay = 0) => {
      const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t + delay);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + delay + dur);
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t + delay); g.gain.exponentialRampToValueAtTime(vol, t + delay + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + delay + dur);
      o.connect(g); g.connect(this.sfxBus!); o.start(t + delay); o.stop(t + delay + dur + 0.05);
    };
    switch (name) {
      case 'click': tone(660, 0.07, 'square', 0.05, 420); break;
      case 'select': tone(520, 0.06, 'triangle', 0.06, 640); break;
      case 'place': tone(180, 0.12, 'sawtooth', 0.1, 90); tone(320, 0.08, 'triangle', 0.08, 260, 0.05); break;
      case 'error': tone(160, 0.16, 'square', 0.08, 120); break;
      case 'attack': tone(110, 0.1, 'sawtooth', 0.1, 70); noiseBurst(ctx, this.sfxBus, t, 0.09, 0.08, 1400); break;
      case 'arrow': noiseBurst(ctx, this.sfxBus, t, 0.07, 0.05, 2600); break;
      case 'hit': noiseBurst(ctx, this.sfxBus, t, 0.06, 0.06, 900); tone(140, 0.07, 'triangle', 0.06, 90); break;
      case 'boom': noiseBurst(ctx, this.sfxBus, t, 0.4, 0.16, 220); tone(70, 0.35, 'sine', 0.14, 38); break;
      case 'bell': [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.7, 'sine', 0.09, undefined, i * 0.11)); break;
      case 'horn': tone(196, 0.7, 'sawtooth', 0.09, 220); tone(246.94, 0.7, 'triangle', 0.06, 277, 0.05); break;
      case 'wololo': [392, 440, 523, 440].forEach((f, i) => tone(f, 0.16, 'triangle', 0.08, undefined, i * 0.1)); break;
      case 'victory': [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, 0.5, 'triangle', 0.1, undefined, i * 0.14)); break;
      case 'defeat': [392, 349, 311, 262].forEach((f, i) => tone(f, 0.55, 'sine', 0.1, undefined, i * 0.2)); break;
      case 'ageUp': [262, 330, 392, 523, 659].forEach((f, i) => tone(f, 0.42, 'triangle', 0.09, undefined, i * 0.09)); break;
      case 'gold': tone(880, 0.08, 'sine', 0.045, 1320); tone(1320, 0.1, 'sine', 0.03, 1760, 0.05); break;
      case 'build': tone(140, 0.06, 'square', 0.05, 110); break;
      default: break;
    }
  }
  update(dt: number) {
    const ctx = this.ctx; if (!ctx || !this.started || ctx.state === 'suspended') return;
    const t = ctx.currentTime; const nf = this.nightFactor;
    // 风噪缓慢起伏
    this.windT -= dt;
    if (this.windT <= 0 && this.windFilter && this.windGain) {
      this.windT = 1.4 + Math.random() * 1.6;
      this.windFilter.frequency.setTargetAtTime(320 + Math.random() * 560, t, 0.9);
      this.windGain.gain.setTargetAtTime(0.022 + Math.random() * 0.02 + nf * 0.012, t, 1.1);
    }
    // 白昼鸟鸣
    this.chirpT -= dt;
    if (this.chirpT <= 0) {
      this.chirpT = 2.6 + Math.random() * 5.5;
      if (nf < 0.6 && this.sfxBus) {
        const base = 1900 + Math.random() * 1400; const n = 2 + Math.floor(Math.random() * 3);
        for (let i = 0; i < n; i++) {
          const o = ctx.createOscillator(); o.type = 'sine'; const st = t + i * 0.11;
          o.frequency.setValueAtTime(base * (0.9 + Math.random() * 0.2), st); o.frequency.exponentialRampToValueAtTime(base * 1.35, st + 0.07);
          const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, st); g.gain.exponentialRampToValueAtTime(0.022, st + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, st + 0.1);
          o.connect(g); g.connect(this.sfxBus); o.start(st); o.stop(st + 0.14);
        }
      }
    }
    // 夜晚虫鸣
    this.cricketT -= dt;
    if (this.cricketT <= 0) {
      this.cricketT = 0.32 + Math.random() * 0.5;
      if (nf > 0.45 && this.sfxBus) {
        const f = 3600 + Math.random() * 900;
        for (let i = 0; i < 3; i++) {
          const o = ctx.createOscillator(); o.type = 'triangle'; const st = t + i * 0.055;
          o.frequency.setValueAtTime(f, st);
          const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, st); g.gain.exponentialRampToValueAtTime(0.016 * nf, st + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, st + 0.04);
          o.connect(g); g.connect(this.sfxBus); o.start(st); o.stop(st + 0.06);
        }
      }
    }
    // 战斗鼓点
    if (this.intensity > 0.02) {
      this.drumT -= dt;
      if (this.drumT <= 0 && this.musicBus) {
        this.drumT = 0.42 + Math.random() * 0.3;
        const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(96, t); o.frequency.exponentialRampToValueAtTime(44, t + 0.22);
        const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.08 * this.intensity, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
        o.connect(g); g.connect(this.musicBus); o.start(t); o.stop(t + 0.35);
      }
    }
  }
}
function noiseBurst(ctx: AudioContext, dest: AudioNode, t: number, dur: number, vol: number, center: number) {
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur)); const buf = ctx.createBuffer(1, len, ctx.sampleRate); const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buf;
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = center; f.Q.value = 0.8;
  const g = ctx.createGain(); g.gain.value = vol;
  src.connect(f); f.connect(g); g.connect(dest); src.start(t);
}