"use strict";

var AUDIO = {
  ctx: null,
  master: null,
  bgmBus: null,
  sfxBus: null,
  compressor: null,
  buffers: {},
  layers: [],
  titleSrc: null,
  titleGain: null,
  mode: null,
  ready: false,
  loading: false,
  noiseBuf: null,
  volume: 0.8,
  muted: false,

  applyVolume: function () {
    if (!this.master) return;
    var v = this.muted ? 0 : this.volume;
    this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.04);
  },

  init: function () {
    var self = this;
    if (this.ctx) {
      if (this.ctx.state === "suspended") this.ctx.resume();
      return Promise.resolve();
    }
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
    } catch (e) { return Promise.resolve(); }
    var ctx = this.ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : this.volume;
    this.compressor = ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -12;
    this.compressor.knee.value = 14;
    this.compressor.ratio.value = 3.2;
    this.compressor.attack.value = 0.006;
    this.compressor.release.value = 0.22;
    this.master.connect(this.compressor);
    this.compressor.connect(ctx.destination);
    this.bgmBus = ctx.createGain();
    this.bgmBus.gain.value = 0.82;
    this.bgmBus.connect(this.master);
    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = 0.95;
    this.sfxBus.connect(this.master);
    if (ctx.state === "suspended") ctx.resume();
    if (!this.loading) {
      this.loading = true;
      this.loadAll();
    }
    return Promise.resolve();
  },

  loadBuffer: function (url) {
    var self = this;
    function toArr(url) {
      if (url.indexOf("data:") === 0) {
        var b64 = url.slice(url.indexOf(",") + 1);
        var bin = atob(b64);
        var len = bin.length;
        var buf = new Uint8Array(len);
        for (var i = 0; i < len; i++) buf[i] = bin.charCodeAt(i);
        return Promise.resolve(buf.buffer);
      }
      return fetch(url).then(function (r) { return r.arrayBuffer(); });
    }
    return toArr(url).then(function (ab) {
      return new Promise(function (res, rej) {
        self.ctx.decodeAudioData(ab, function (b) { res(b); }, function (e) { rej(e); });
      });
    }).catch(function (e) {
      console.warn("audio decode failed", url, e && e.message);
      return null;
    });
  },

  loadAll: function () {
    var self = this;
    var keys = Object.keys(AUDIO_FILES);
    return Promise.all(keys.map(function (k) {
      return self.loadBuffer(AUDIO_FILES[k]).then(function (b) { if (b) self.buffers[k] = b; });
    })).then(function () {
      self.ready = true;
      if (self.mode === "title" && !self.titleSrc) self.playTitle();
    });
  },

  playTitle: function () {
    var self = this;
    this.stopBattle(0.2);
    this.stopTitle(0.3);
    this.mode = "title";
    if (!this.ctx || !this.buffers.title) return;
    var ctx = this.ctx;
    var src = ctx.createBufferSource();
    src.buffer = this.buffers.title;
    src.loop = true;
    var g = ctx.createGain();
    g.gain.value = 0.0001;
    g.gain.linearRampToValueAtTime(0.9, ctx.currentTime + 0.8);
    src.connect(g); g.connect(this.bgmBus);
    src.start();
    this.titleSrc = src;
    this.titleGain = g;
  },

  stopTitle: function (fade) {
    if (!this.titleSrc) return;
    var s = this.titleSrc, g = this.titleGain;
    this.titleSrc = null; this.titleGain = null;
    try {
      var t = this.ctx.currentTime;
      g.gain.cancelScheduledValues(t);
      g.gain.setValueAtTime(g.gain.value, t);
      g.gain.linearRampToValueAtTime(0.0001, t + (fade || 0.4));
      s.stop(t + (fade || 0.4) + 0.05);
    } catch (e) {}
  },

  startBattle: function () {
    this.stopTitle(0.5);
    this.stopBattle(0.1);
    this.mode = "battle";
    if (!this.ctx || !this.buffers.l1) return;
    var ctx = this.ctx;
    var now = ctx.currentTime + 0.06;
    this.layers = [];
    var keys = ["l1", "l2", "l3"];
    for (var i = 0; i < 3; i++) {
      var src = ctx.createBufferSource();
      src.buffer = this.buffers[keys[i]];
      src.loop = true;
      var g = ctx.createGain();
      g.gain.value = i === 0 ? 0.92 : 0.0001;
      src.connect(g); g.connect(this.bgmBus);
      src.start(now);
      this.layers.push({ src: src, gain: g });
    }
  },

  setPhase: function (n) {
    if (!this.ctx || this.layers.length < 3) return;
    var now = this.ctx.currentTime;
    var targets = n <= 1 ? [0.92, 0, 0] : n === 2 ? [0.74, 0.95, 0] : [0.55, 0.78, 1.0];
    for (var i = 0; i < 3; i++) {
      var p = this.layers[i].gain.gain;
      var cur = p.value;
      p.cancelScheduledValues(now);
      p.setValueAtTime(cur, now);
      if (targets[i] <= 0) p.linearRampToValueAtTime(0.0001, now + 0.6);
      else p.linearRampToValueAtTime(targets[i], now + 0.55);
    }
  },

  stopBattle: function (fade) {
    if (!this.layers.length) return;
    var L = this.layers;
    this.layers = [];
    var t = this.ctx.currentTime;
    var f = fade === undefined ? 0.6 : fade;
    for (var i = 0; i < L.length; i++) {
      try {
        var p = L[i].gain.gain;
        p.cancelScheduledValues(t);
        p.setValueAtTime(p.value, t);
        p.linearRampToValueAtTime(0.0001, t + f);
        L[i].src.stop(t + f + 0.05);
      } catch (e) {}
    }
  },

  cue: function (name, gain) {
    if (!this.ctx || !this.buffers[name]) return;
    var ctx = this.ctx;
    var src = ctx.createBufferSource();
    src.buffer = this.buffers[name];
    var g = ctx.createGain();
    g.gain.value = gain === undefined ? 0.9 : gain;
    src.connect(g); g.connect(this.bgmBus);
    src.start();
  },

  suspend: function (on) {
    if (!this.ctx) return;
    try {
      if (on && this.ctx.state === "running") this.ctx.suspend();
      else if (!on && this.ctx.state === "suspended") this.ctx.resume();
    } catch (e) {}
  },

  /* ---------------- SFX synthesis ---------------- */
  getNoise: function () {
    if (!this.noiseBuf) {
      var ctx = this.ctx;
      var b = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      var d = b.getChannelData(0);
      for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.noiseBuf = b;
    }
    return this.noiseBuf;
  },

  _tone: function (type, f0, f1, dur, peak, t0, dest) {
    var ctx = this.ctx;
    var o = ctx.createOscillator();
    var g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(Math.max(20, f0), t0);
    if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + Math.min(0.014, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(dest || this.sfxBus);
    o.start(t0); o.stop(t0 + dur + 0.03);
  },

  _noise: function (dur, peak, t0, ftype, f0, f1, q, dest) {
    var ctx = this.ctx;
    var s = ctx.createBufferSource();
    s.buffer = this.getNoise();
    s.loop = true;
    var f = ctx.createBiquadFilter();
    f.type = ftype || "bandpass";
    f.Q.value = q || 1;
    f.frequency.setValueAtTime(f0, t0);
    if (f1 && f1 !== f0) f.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t0 + dur);
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(f); f.connect(g); g.connect(dest || this.sfxBus);
    s.start(t0, Math.random() * 0.4); s.stop(t0 + dur + 0.03);
  },

  _bell: function (f, dur, peak, t0) {
    var parts = [[1, 1], [2, 0.4], [2.76, 0.28], [4.07, 0.14], [5.4, 0.08]];
    for (var i = 0; i < parts.length; i++) {
      this._tone("sine", f * parts[i][0], f * parts[i][0], dur / (1 + i * 0.35), peak * parts[i][1], t0);
    }
  },

  sfx: function (name, opt) {
    if (!this.ctx || this.muted) return;
    var ctx = this.ctx;
    if (ctx.state === "suspended") return;
    var t = ctx.currentTime + (opt && opt.delay ? opt.delay : 0);
    var p = opt || {};
    switch (name) {
      case "click": this._tone("triangle", 880, 1320, 0.07, 0.14, t); break;
      case "hover": this._tone("sine", 1200, 1200, 0.03, 0.04, t); break;
      case "select": this._tone("triangle", 660, 990, 0.09, 0.14, t); break;
      case "nosp":
        this._tone("square", 150, 110, 0.12, 0.1, t);
        this._tone("square", 130, 90, 0.14, 0.1, t + 0.11); break;
      case "swing": this._noise(0.17, 0.22, t, "bandpass", 450, 3400, 1.3); break;
      case "hit":
        this._noise(0.08, 0.3, t, "bandpass", 900, 500, 0.8);
        this._tone("sine", 180, 62, 0.12, 0.32, t); break;
      case "crit":
        this._noise(0.1, 0.34, t, "bandpass", 1400, 700, 0.8);
        this._tone("sine", 190, 60, 0.14, 0.34, t);
        this._tone("triangle", 1900, 2500, 0.18, 0.16, t + 0.01);
        this._tone("sine", 2600, 2600, 0.22, 0.08, t + 0.03); break;
      case "skill":
        this._noise(0.24, 0.2, t, "bandpass", 300, 2600, 1.4);
        this._tone("triangle", 520, 1040, 0.2, 0.12, t + 0.06); break;
      case "follow":
        this._noise(0.12, 0.22, t, "bandpass", 800, 3600, 1.4);
        this._tone("triangle", 1250, 1900, 0.12, 0.14, t + 0.06);
        this._noise(0.12, 0.2, t + 0.14, "bandpass", 1200, 4200, 1.4); break;
      case "push":
        this._tone("sine", 720, 160, 0.3, 0.18, t);
        this._noise(0.28, 0.16, t, "bandpass", 1600, 280, 1.0); break;
      case "shield":
        this._tone("sine", 440, 660, 0.34, 0.1, t);
        this._tone("sine", 660, 990, 0.34, 0.08, t + 0.05);
        this._tone("sine", 880, 1320, 0.36, 0.07, t + 0.1); break;
      case "heal":
        this._tone("sine", 660, 660, 0.2, 0.11, t);
        this._tone("sine", 880, 880, 0.2, 0.11, t + 0.07);
        this._tone("sine", 1320, 1320, 0.3, 0.11, t + 0.14); break;
      case "break":
        this._noise(0.06, 0.42, t, "highpass", 2600, 6000, 0.8);
        this._noise(0.05, 0.34, t + 0.07, "highpass", 3200, 7000, 0.8);
        this._tone("triangle", 2400, 1500, 0.5, 0.14, t);
        this._tone("sine", 620, 160, 0.7, 0.3, t);
        this._noise(0.4, 0.18, t + 0.09, "highpass", 5000, 3000, 0.7); break;
      case "ult":
        this._noise(0.5, 0.26, t, "bandpass", 200, 5200, 0.9);
        this._tone("sawtooth", 90, 240, 0.42, 0.09, t);
        this._bell(880, 0.5, 0.1, t + 0.32); break;
      case "ultHit":
        this._tone("sine", 120, 34, 0.62, 0.48, t);
        this._noise(0.45, 0.4, t, "lowpass", 2200, 260, 0.8);
        this._tone("triangle", 1320, 1760, 0.32, 0.12, t);
        this._bell(660, 0.6, 0.1, t + 0.02); break;
      case "tick": this._tone("sine", 2100, 1850, 0.045, 0.1, t); break;
      case "bell": this._bell(p.f || 660, 1.0, 0.16, t); break;
      case "warning":
        this._bell(740, 0.7, 0.13, t);
        this._bell(740, 0.7, 0.13, t + 0.24);
        this._bell(740, 0.7, 0.13, t + 0.48); break;
      case "popup":
        this._tone("square", 880, 880, 0.07, 0.07, t);
        this._tone("square", 1108, 1108, 0.07, 0.07, t + 0.08);
        this._tone("square", 1318, 1318, 0.12, 0.07, t + 0.16); break;
      case "lastbell":
        this._bell(146.8, 2.0, 0.32, t);
        this._tone("sine", 64, 30, 0.9, 0.42, t);
        this._noise(0.6, 0.18, t, "lowpass", 1200, 200, 0.8); break;
      case "win":
        this._tone("triangle", 587, 587, 0.22, 0.14, t);
        this._tone("triangle", 740, 740, 0.22, 0.14, t + 0.13);
        this._tone("triangle", 880, 880, 0.22, 0.14, t + 0.26);
        this._tone("triangle", 1175, 1175, 0.6, 0.16, t + 0.39);
        this._bell(587, 1.2, 0.1, t + 0.39); break;
      case "lose":
        this._tone("triangle", 440, 440, 0.34, 0.12, t);
        this._tone("triangle", 349, 349, 0.34, 0.12, t + 0.25);
        this._tone("triangle", 294, 294, 0.34, 0.12, t + 0.5);
        this._tone("triangle", 220, 220, 0.9, 0.13, t + 0.75); break;
      case "heartbeat":
        this._tone("sine", 72, 40, 0.18, 0.3, t);
        this._tone("sine", 68, 38, 0.2, 0.24, t + 0.2); break;
      case "ad":
        this._tone("triangle", 784, 784, 0.14, 0.12, t);
        this._tone("triangle", 1047, 1047, 0.3, 0.12, t + 0.15); break;
      case "sp": this._tone("triangle", 1500, 2000, 0.07, 0.08, t); break;
      default: break;
    }
  }
};