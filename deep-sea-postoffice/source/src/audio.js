(function () {
  const DL = (window.DL = window.DL || {});
  const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

  DL.AudioSys = class {
    constructor() {
      this.ctx = null;
      this.enabled = true;
      this.ready = false;
      this.cam = new THREE.Vector3(0, 14, 60);
      this.tk = { bubble: 0, crackle: 0, quill: 0, creak: 0 };
      this.mb = { playing: false, token: 0, timer: 0 };
      this.kettleLevel = 0;
      this.whaleLevel = 0;
    }

    init() {
      if (this.ctx) return;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = (this.ctx = new AC());
      this.master = ctx.createGain();
      this.master.gain.value = this.enabled ? 0.85 : 0;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -18;
      comp.knee.value = 18;
      comp.ratio.value = 4;
      this.master.connect(comp);
      comp.connect(ctx.destination);
      // reverb
      const len = Math.floor(ctx.sampleRate * 2.6);
      const ir = ctx.createBuffer(2, len, ctx.sampleRate);
      for (let c = 0; c < 2; c++) {
        const d = ir.getChannelData(c);
        for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6) * (i < 500 ? i / 500 : 1);
      }
      this.rev = ctx.createConvolver();
      this.rev.buffer = ir;
      const revOut = ctx.createGain();
      revOut.gain.value = 0.55;
      this.rev.connect(revOut);
      revOut.connect(this.master);
      this.revIn = ctx.createGain();
      this.revIn.gain.value = 1;
      this.revIn.connect(this.rev);
      // noise buffer
      const nlen = ctx.sampleRate * 3;
      const nb = ctx.createBuffer(1, nlen, ctx.sampleRate);
      const nd = nb.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < nlen; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99765 * b0 + w * 0.099;
        b1 = 0.963 * b1 + w * 0.283;
        b2 = 0.57 * b2 + w * 1.019;
        nd[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2;
      }
      this.noiseBuf = nb;
      const wnlen = ctx.sampleRate * 2;
      const wb = ctx.createBuffer(1, wnlen, ctx.sampleRate);
      const wd = wb.getChannelData(0);
      for (let i = 0; i < wnlen; i++) wd[i] = Math.random() * 2 - 1;
      this.whiteBuf = wb;
      // deep sea drone
      const dg = ctx.createGain();
      dg.gain.value = 0.0;
      dg.gain.linearRampToValueAtTime(0.34, ctx.currentTime + 4);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 170;
      lp.Q.value = 0.6;
      const src = ctx.createBufferSource();
      src.buffer = nb;
      src.loop = true;
      src.connect(lp);
      lp.connect(dg);
      dg.connect(this.master);
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.07;
      const lg = ctx.createGain();
      lg.gain.value = 55;
      lfo.connect(lg);
      lg.connect(lp.frequency);
      lfo.start();
      src.start();
      this.droneGain = dg;
      // two sub sine voices
      for (const [f, g, lf] of [[49, 0.05, 0.11], [73.5, 0.022, 0.16]]) {
        const o = ctx.createOscillator();
        o.type = 'sine';
        o.frequency.value = f;
        const og = ctx.createGain();
        og.gain.value = g;
        const l2 = ctx.createOscillator();
        l2.frequency.value = lf;
        const l2g = ctx.createGain();
        l2g.gain.value = g * 0.7;
        l2.connect(l2g);
        l2g.connect(og.gain);
        o.connect(og);
        og.connect(this.master);
        o.start();
        l2.start();
      }
      // water hiss bed (very soft)
      const hs = ctx.createBufferSource();
      hs.buffer = wb;
      hs.loop = true;
      const hf = ctx.createBiquadFilter();
      hf.type = 'bandpass';
      hf.frequency.value = 520;
      hf.Q.value = 0.5;
      const hg = ctx.createGain();
      hg.gain.value = 0.028;
      hs.connect(hf);
      hf.connect(hg);
      hg.connect(this.master);
      hs.start();
      this.ready = true;
    }

    resume() {
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    }

    setEnabled(on) {
      this.enabled = on;
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(t);
      this.master.gain.linearRampToValueAtTime(on ? 0.85 : 0.0, t + 0.25);
    }

    setCam(v) {
      this.cam.copy(v);
    }

    _prox(p, far = 16) {
      if (!p) return 1;
      const dx = p[0] - this.cam.x, dy = p[1] - this.cam.y, dz = p[2] - this.cam.z;
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      return 1 / (1 + d / far);
    }

    _noise(t0, dur, type, freq, q, gain, dest, endFreq) {
      const ctx = this.ctx;
      const s = ctx.createBufferSource();
      s.buffer = this.whiteBuf;
      s.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.setValueAtTime(freq, t0);
      if (endFreq) f.frequency.exponentialRampToValueAtTime(endFreq, t0 + dur);
      f.Q.value = q;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(gain, t0 + Math.min(0.02, dur * 0.2));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      s.connect(f);
      f.connect(g);
      g.connect(dest || this.master);
      s.start(t0);
      s.stop(t0 + dur + 0.05);
    }

    _tone(t0, f0, f1, dur, gain, type = 'sine', dest, attack = 0.01, rev = 0) {
      const ctx = this.ctx;
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(f0, t0);
      if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(gain, t0 + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g);
      g.connect(dest || this.master);
      if (rev > 0) {
        const rg = ctx.createGain();
        rg.gain.value = rev;
        g.connect(rg);
        rg.connect(this.revIn);
      }
      o.start(t0);
      o.stop(t0 + dur + 0.05);
      return o;
    }

    // ---------------------------------------------------- sfx
    bubble(pos, k = 1) {
      if (!this.ready) return;
      const t = this.ctx.currentTime, g = k * this._prox(pos, 18);
      const f = 320 + Math.random() * 520;
      this._tone(t, f, f * 1.7, 0.09 + Math.random() * 0.05, 0.05 * g, 'sine');
    }

    quill(pos) {
      if (!this.ready) return;
      const t = this.ctx.currentTime, g = 0.12 + 0.88 * this._prox(pos, 9);
      for (let i = 0; i < 6; i++) {
        const tt = t + i * 0.11 + Math.random() * 0.03;
        this._noise(tt, 0.07 + Math.random() * 0.05, 'bandpass', 2600 + Math.random() * 1800, 1.6, 0.09 * g);
      }
    }

    postmark(pos) {
      if (!this.ready) return;
      const t = this.ctx.currentTime, g = 0.45 + 0.55 * this._prox(pos, 12);
      this._tone(t, 130, 48, 0.2, 0.5 * g, 'sine');
      this._noise(t, 0.05, 'highpass', 2400, 0.7, 0.16 * g);
      this._noise(t + 0.01, 0.09, 'lowpass', 600, 0.8, 0.22 * g);
    }

    bell(pos) {
      if (!this.ready) return;
      const t = this.ctx.currentTime, g = 0.4 + 0.6 * this._prox(pos, 13);
      const base = 880;
      [[1, 0.3, 2.4], [2.02, 0.16, 1.8], [2.76, 0.1, 1.3], [4.07, 0.06, 0.9], [5.4, 0.04, 0.6]].forEach(([m, a, d], i) => {
        this._tone(t, base * m * (1 + i * 0.0012), base * m, d, a * g * 0.55, 'sine', null, 0.004, 0.5);
      });
      this._noise(t, 0.03, 'bandpass', 5200, 1.2, 0.06 * g);
    }

    mailbox(pos) {
      if (!this.ready) return;
      const t = this.ctx.currentTime, g = 0.35 + 0.65 * this._prox(pos, 12);
      this._noise(t, 0.045, 'bandpass', 2100, 2.2, 0.22 * g);
      this._tone(t, 640, 260, 0.07, 0.1 * g, 'triangle');
      this._noise(t + 0.085, 0.05, 'bandpass', 1300, 2.0, 0.16 * g);
      this._tone(t + 0.085, 420, 190, 0.09, 0.09 * g, 'triangle');
    }

    chute(pos) {
      if (!this.ready) return;
      const t = this.ctx.currentTime, g = 0.35 + 0.65 * this._prox(pos, 12);
      for (let i = 0; i < 9; i++) {
        const tt = t + i * 0.075 + Math.random() * 0.02;
        this._tone(tt, 1150 - i * 70 + Math.random() * 60, 0, 0.07, 0.07 * g, 'triangle', null, 0.003, 0.35);
        this._noise(tt, 0.03, 'bandpass', 3200, 2.0, 0.05 * g);
      }
    }

    scale(pos) {
      if (!this.ready) return;
      const t = this.ctx.currentTime, g = 0.4 + 0.6 * this._prox(pos, 11);
      this._tone(t, 1568, 1568, 0.7, 0.12 * g, 'sine', null, 0.004, 0.6);
      this._tone(t, 2349, 2349, 0.45, 0.07 * g, 'sine', null, 0.004, 0.6);
      this._tone(t, 3136, 3136, 0.25, 0.04 * g, 'sine', null, 0.004, 0.6);
    }

    chime(pos) {
      if (!this.ready) return;
      const t = this.ctx.currentTime, g = 0.35 + 0.65 * this._prox(pos, 13);
      for (let i = 0; i < 8; i++) {
        const tt = t + i * 0.085 + Math.random() * 0.06;
        const f = 1700 + Math.random() * 2300;
        this._tone(tt, f, f * 0.995, 0.32, 0.06 * g, 'sine', null, 0.003, 0.7);
        this._tone(tt, f * 2.3, f * 2.3, 0.14, 0.025 * g, 'sine', null, 0.003, 0.7);
      }
    }

    // ---------------------------------------------------- music box lullaby
    musicboxStart(loop = true) {
      if (!this.ready) return;
      const M = this.mb;
      M.token++;
      const token = M.token;
      M.playing = true;
      const seq = [
        [76, 1], [74, 1], [72, 1], [74, 1], [76, 1], [79, 1],
        [81, 1.5], [79, 0.5], [76, 1], [74, 2], [76, 1],
        [74, 1], [72, 1], [74, 1], [76, 1], [74, 1], [72, 1],
        [72, 1], [69, 1], [72, 1], [72, 2.2],
      ];
      const beat = 0.56;
      const play = () => {
        if (M.token !== token || !M.playing) return;
        const ctx = this.ctx;
        let tt = ctx.currentTime + 0.06;
        for (const [n, b] of seq) {
          const f = midi(n) * Math.pow(2, (Math.random() * 26 - 13) / 1200);
          this._tone(tt, f, f, 1.5 + b * 0.4, 0.11, 'triangle', null, 0.004, 0.8);
          this._tone(tt, f * 2.0, f * 2.0, 0.6, 0.036, 'sine', null, 0.003, 0.8);
          this._tone(tt, f * 3.01, f * 3.01, 0.22, 0.014, 'sine', null, 0.002, 0.8);
          this._noise(tt, 0.022, 'bandpass', 4200, 1.0, 0.035);
          // soft bass on bar starts (every 3 beats)
          tt += b * beat;
        }
        const total = (seq.reduce((a, s) => a + s[1], 0) * beat + 0.6) * 1000;
        if (loop) M.timer = setTimeout(play, total);
        else M.timer = setTimeout(() => (M.playing = false), total - 600);
      };
      clearTimeout(M.timer);
      play();
    }

    musicboxStop() {
      this.mb.token++;
      this.mb.playing = false;
      clearTimeout(this.mb.timer);
    }

    // ---------------------------------------------------- kettle
    kettleBlow(pos) {
      if (!this.ready) return;
      const t = this.ctx.currentTime, g = 0.3 + 0.7 * this._prox(pos, 10);
      for (let i = 0; i < 3; i++) {
        const tt = t + i * 0.42 + Math.random() * 0.08;
        const f = 1750 + Math.random() * 380;
        this._tone(tt, f, f * 1.22, 0.5, 0.07 * g, 'sine', null, 0.12, 0.5);
        this._noise(tt, 0.55, 'bandpass', 4400, 1.4, 0.05 * g);
      }
    }

    // ---------------------------------------------------- whale song (3 notes)
    whaleSong(pos) {
      if (!this.ready) return;
      const t = this.ctx.currentTime;
      const g = (pos ? 0.35 + 0.65 * this._prox(pos, 34) : 0.8) * (0.5 + 0.5 * this.whaleLevel);
      const notes = [[112, 74, 2.6, 0.0], [88, 132, 2.0, 2.4], [70, 54, 3.2, 4.3]];
      for (const [f0, f1, d, off] of notes) {
        const tt = t + off;
        const ctx = this.ctx;
        const o = ctx.createOscillator();
        o.type = 'sine';
        o.frequency.setValueAtTime(f0, tt);
        o.frequency.exponentialRampToValueAtTime(f1, tt + d * 0.75);
        o.frequency.exponentialRampToValueAtTime(f1 * 0.96, tt + d);
        const vib = ctx.createOscillator();
        vib.frequency.value = 5.2;
        const vg = ctx.createGain();
        vg.gain.value = 1.6;
        vib.connect(vg);
        vg.connect(o.frequency);
        const o2 = ctx.createOscillator();
        o2.type = 'triangle';
        o2.frequency.setValueAtTime(f0 * 2, tt);
        o2.frequency.exponentialRampToValueAtTime(f1 * 2, tt + d * 0.75);
        const g2 = ctx.createGain();
        g2.gain.value = 0.18;
        o2.connect(g2);
        const env = ctx.createGain();
        env.gain.setValueAtTime(0.0001, tt);
        env.gain.exponentialRampToValueAtTime(0.3 * g, tt + d * 0.3);
        env.gain.exponentialRampToValueAtTime(0.0001, tt + d);
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 420;
        o.connect(env);
        g2.connect(env);
        env.connect(lp);
        lp.connect(this.master);
        const rg = ctx.createGain();
        rg.gain.value = 0.9;
        lp.connect(rg);
        rg.connect(this.revIn);
        o.start(tt);
        o.stop(tt + d + 0.1);
        o2.start(tt);
        o2.stop(tt + d + 0.1);
        vib.start(tt);
        vib.stop(tt + d + 0.1);
      }
    }

    ui(kind = 'click') {
      if (!this.ready) return;
      const t = this.ctx.currentTime;
      if (kind === 'click') this._tone(t, 720, 520, 0.06, 0.07, 'sine', null, 0.003);
      else if (kind === 'open') {
        this._tone(t, 520, 520, 0.14, 0.07, 'sine', null, 0.004, 0.4);
        this._tone(t + 0.07, 780, 780, 0.2, 0.06, 'sine', null, 0.004, 0.4);
      } else if (kind === 'back') {
        this._tone(t, 660, 660, 0.12, 0.06, 'sine', null, 0.004, 0.3);
        this._tone(t + 0.06, 440, 440, 0.18, 0.055, 'sine', null, 0.004, 0.3);
      } else if (kind === 'letter') {
        this._tone(t, 880, 880, 0.5, 0.08, 'sine', null, 0.01, 0.8);
        this._tone(t + 0.12, 1320, 1320, 0.6, 0.06, 'sine', null, 0.01, 0.8);
        this._tone(t + 0.24, 1760, 1760, 0.8, 0.05, 'sine', null, 0.01, 0.8);
      }
    }

    // ---------------------------------------------------- ambient scheduler
    update(dt, t, info) {
      if (!this.ready || !this.enabled) return;
      const tk = this.tk;
      // bubbles
      tk.bubble -= dt;
      if (tk.bubble <= 0) {
        tk.bubble = 0.22 + Math.random() * 0.75;
        this.bubble(null, 0.5 + Math.random() * 0.5);
      }
      // stove crackle when near tea corner
      const kp = DL.POS && DL.POS.kettle ? DL.POS.kettle : null;
      const kProx = kp ? this._prox(kp, 7) : 0;
      tk.crackle -= dt;
      if (tk.crackle <= 0) {
        tk.crackle = 0.08 + Math.random() * 0.3;
        const g = 0.05 + kProx * 0.5;
        this._noise(this.ctx.currentTime, 0.012 + Math.random() * 0.02, 'bandpass', 1800 + Math.random() * 2600, 2.5, 0.1 * g);
        if (Math.random() < 0.25) this._tone(this.ctx.currentTime, 180 + Math.random() * 120, 90, 0.05, 0.05 * g, 'triangle');
      }
      // gentle quill scratches while looking at the desk
      const dp = DL.POS && DL.POS.letterDesk ? DL.POS.letterDesk : null;
      if (dp) {
        const dProx = this._prox(dp, 7);
        tk.quill -= dt;
        if (tk.quill <= 0) {
          tk.quill = 2.5 + Math.random() * 4.5;
          if (dProx > 0.25 && !this.mb.playing) this.quill(dp);
        }
      }
      // rare structural creak
      tk.creak -= dt;
      if (tk.creak <= 0) {
        tk.creak = 9 + Math.random() * 14;
        const tt = this.ctx.currentTime;
        const f = 90 + Math.random() * 60;
        this._tone(tt, f, f * 0.72, 1.6, 0.05, 'sawtooth', null, 0.4);
        this._noise(tt, 1.4, 'lowpass', 260, 0.8, 0.06);
      }
    }
  };
})();
