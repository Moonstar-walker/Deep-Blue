// Procedural ambient sound: surf, breeze, wind chimes, rain and the train. Nothing is loaded; everything is synthesised.
export class AmbientAudio {
  constructor() {
    this.ctx = null;
    this.on = false;
    this.lastDoor = 0;
    this.chimeTimer = 2;
    this.clack = 0;
  }

  build() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return false;
    const ctx = new Ctx();
    this.ctx = ctx;
    const master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);
    this.master = master;
    const len = ctx.sampleRate * 3;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = white * 0.35 + last * 6;
    }
    this.noise = buf;
    const layer = (type, freq, q, gain) => {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.playbackRate.value = 0.8 + Math.random() * 0.4;
      const filter = ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = freq;
      filter.Q.value = q;
      const g = ctx.createGain();
      g.gain.value = gain;
      src.connect(filter).connect(g).connect(master);
      src.start();
      return { filter, gain: g };
    };
    this.surf = layer('lowpass', 520, 0.4, 0.0);
    this.wind = layer('bandpass', 900, 0.5, 0.0);
    this.rumble = layer('lowpass', 150, 0.8, 0.0);
    this.rain = layer('highpass', 2400, 0.3, 0.0);
    return true;
  }

  toggle() {
    if (!this.ctx && !this.build()) return false;
    this.on = !this.on;
    if (this.on) this.ctx.resume();
    const t = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(t);
    this.master.gain.setTargetAtTime(this.on ? 0.55 : 0, t, 0.25);
    return this.on;
  }

  ping(freq, gain, decay) {
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + decay + 0.05);
  }

  clackHit(strength) {
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 180;
    f.Q.value = 2.5;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.5 * strength, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    src.connect(f).connect(g).connect(this.master);
    src.start(t, Math.random() * 2, 0.12);
  }

  update(dt, train, env, camera) {
    if (!this.ctx || !this.on) return;
    const t = this.ctx.currentTime;
    const now = performance.now() / 1000;
    this.surf.gain.gain.setTargetAtTime(0.16 + 0.1 * Math.sin(now * 0.7) + 0.05 * Math.sin(now * 0.23), t, 0.2);
    this.surf.filter.frequency.setTargetAtTime(480 + 220 * Math.sin(now * 0.7), t, 0.3);
    this.wind.gain.gain.setTargetAtTime(0.035 + 0.02 * Math.sin(now * 0.31), t, 0.4);
    this.rain.gain.gain.setTargetAtTime(0.1 * env.current.rain, t, 0.5);
    const speed = Math.abs(train.speed);
    const dist = camera ? Math.hypot(camera.position.x, camera.position.z - train.z) : 30;
    const near = 1 / (1 + dist / 45);
    this.rumble.gain.gain.setTargetAtTime(Math.min(1, speed / 16) * 0.5 * near, t, 0.15);
    if (speed > 1) {
      this.clack += dt * speed;
      if (this.clack > 9) {
        this.clack = 0;
        this.clackHit(near);
        setTimeout(() => this.on && this.clackHit(near), 130);
      }
    }
    this.chimeTimer -= dt;
    if (this.chimeTimer <= 0) {
      this.chimeTimer = 2.5 + Math.random() * 5;
      const notes = [1568, 1760, 2093, 2349, 2637, 3136];
      const n = 1 + Math.floor(Math.random() * 3);
      for (let i = 0; i < n; i++) setTimeout(() => this.on && this.ping(notes[Math.floor(Math.random() * notes.length)], 0.035, 1.8), i * (120 + Math.random() * 160));
    }
    if (train.door > 0.5 && this.lastDoor <= 0.5) {
      this.ping(880, 0.07, 0.9);
      setTimeout(() => this.on && this.ping(698, 0.07, 1.2), 320);
    } else if (train.door < 0.5 && this.lastDoor >= 0.5) {
      this.ping(698, 0.07, 0.9);
      setTimeout(() => this.on && this.ping(880, 0.07, 1.2), 320);
    }
    this.lastDoor = train.door;
  }
}
