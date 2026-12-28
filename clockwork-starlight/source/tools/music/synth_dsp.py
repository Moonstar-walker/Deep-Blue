"""Pure-Python DSP synthesis: modern electronic drum kits + cinematic transitions (numpy/scipy)."""
import numpy as np
from scipy import signal

import config

SR = config.SR
N = config.N_RENDER
N_LOOP = config.N_LOOP
SPB = config.SEC_PER_BEAT


def bt(bar, step):
    return ((bar - 1) * 4.0 + step * 0.25) * SPB


def _t(dur):
    return np.arange(int(dur * SR), dtype=np.float64) / SR


def _sos(kind, fc, order=2):
    return signal.butter(order, np.asarray(fc) / (SR / 2.0), btype=kind, output='sos')


def _filt(x, kind, fc, order=2):
    return signal.sosfilt(_sos(kind, fc, order), x)


_rng = np.random.default_rng(20261228)


def _noise(n):
    return _rng.standard_normal(n)


def kick_soft(f0=150.0, f1=47.0, dur=0.36, decay=8.5, click=0.22, drive=1.0, pitch_decay=26.0):
    t = _t(dur)
    freq = f1 + (f0 - f1) * np.exp(-t * pitch_decay)
    phase = 2 * np.pi * np.cumsum(freq) / SR
    body = np.sin(phase) * np.exp(-t * decay)
    body += 0.35 * np.sin(2 * phase) * np.exp(-t * decay * 2.2)
    if drive != 1.0:
        body = np.tanh(body * drive) / np.tanh(drive)
    c = _noise(len(t)) * np.exp(-t * 900.0) * click
    c = _filt(c, 'highpass', 1800.0)
    out = body + c
    out[:64] *= np.linspace(0, 1, 64)
    return out.astype(np.float32)


def kick_hard():
    return kick_soft(f0=190.0, f1=52.0, dur=0.3, decay=10.5, click=0.34, drive=2.2, pitch_decay=34.0)


def snare(bright=1.0, dur=0.24, decay=17.0, body=0.55):
    t = _t(dur)
    n = _noise(len(t))
    n = _filt(n, 'bandpass', [1400.0, 6200.0 * bright], 2)
    n = n * np.exp(-t * decay)
    tone = (np.sin(2 * np.pi * 188.0 * t) + 0.6 * np.sin(2 * np.pi * 331.0 * t)) * np.exp(-t * 28.0)
    out = n * 0.9 + tone * body
    out[:32] *= np.linspace(0, 1, 32)
    return np.tanh(out * 1.4).astype(np.float32)


def clap(dur=0.3, decay=14.0):
    t = _t(dur)
    n = _noise(len(t))
    n = _filt(n, 'bandpass', [900.0, 3600.0], 2)
    env = np.zeros_like(t)
    for off in (0.0, 0.011, 0.022, 0.034):
        idx = int(off * SR)
        env[idx:] = np.maximum(env[idx:], np.exp(-(t[:len(t) - idx]) * 110.0) * 0.8)
    env += np.exp(-t * decay) * 0.75
    n[:int(0.034 * SR)] *= 0.6
    return np.tanh(n * env * 2.0).astype(np.float32)


def hat_closed(dur=0.06, decay=70.0, hp=7500.0):
    t = _t(dur)
    n = _filt(_noise(len(t)), 'highpass', hp, 4)
    n = n * np.exp(-t * decay)
    return (n * 0.55).astype(np.float32)


def hat_open(dur=0.28, decay=11.0):
    t = _t(dur)
    n = _filt(_noise(len(t)), 'highpass', 6800.0, 4)
    n += 0.3 * np.sin(2 * np.pi * 8900.0 * t)
    n = n * np.exp(-t * decay)
    return (n * 0.45).astype(np.float32)


def shaker(dur=0.07, decay=52.0):
    t = _t(dur)
    n = _filt(_noise(len(t)), 'bandpass', [4800.0, 9800.0], 2)
    env = np.minimum(t * 260.0, 1.0) * np.exp(-t * decay)
    return (n * env * 0.42).astype(np.float32)


def crash(dur=1.7, decay=2.6, bright=1.0):
    t = _t(dur)
    n = _noise(len(t))
    hi = _filt(n, 'highpass', 3200.0, 2)
    mid = _filt(_noise(len(t)), 'bandpass', [5200.0, 11000.0 * bright], 2)
    partials = np.zeros_like(t)
    for f in (3150.0, 4620.0, 6340.0, 8110.0, 9770.0):
        partials += np.sin(2 * np.pi * f * t + _rng.uniform(0, 6.28)) * 0.12
    env = np.exp(-t * decay) * (1 - np.exp(-t * 400.0))
    out = (hi * 0.55 + mid * 0.6 + partials) * env
    return np.tanh(out * 1.2).astype(np.float32)


def tom(f0=170.0, f1=95.0, dur=0.36, decay=8.0):
    t = _t(dur)
    freq = f1 + (f0 - f1) * np.exp(-t * 18.0)
    body = np.sin(2 * np.pi * np.cumsum(freq) / SR) * np.exp(-t * decay)
    n = _filt(_noise(len(t)), 'bandpass', [300.0, 2200.0], 2) * np.exp(-t * 42.0) * 0.35
    return np.tanh((body + n) * 1.3).astype(np.float32)


def taiko(f0=115.0, f1=56.0, dur=0.85, decay=5.2, drive=1.8):
    t = _t(dur)
    freq = f1 + (f0 - f1) * np.exp(-t * 16.0)
    body = np.sin(2 * np.pi * np.cumsum(freq) / SR) * np.exp(-t * decay)
    thump = _filt(_noise(len(t)), 'lowpass', 240.0, 2) * np.exp(-t * 38.0) * 0.9
    stick = _filt(_noise(len(t)), 'bandpass', [900.0, 3200.0], 2) * np.exp(-t * 140.0) * 0.5
    out = np.tanh((body + thump + stick) * drive) / np.tanh(drive)
    return out.astype(np.float32)


def impact(dur=2.6, f0=74.0, f1=31.0, noise_amt=0.55):
    t = _t(dur)
    freq = f1 + (f0 - f1) * np.exp(-t * 7.0)
    sub = np.sin(2 * np.pi * np.cumsum(freq) / SR) * np.exp(-t * 2.3)
    boom = _filt(_noise(len(t)), 'lowpass', 420.0, 2) * np.exp(-t * 5.0) * 0.8
    air = _filt(_noise(len(t)), 'highpass', 2400.0, 2) * np.exp(-t * 3.4) * noise_amt * 0.5
    out = np.tanh((sub * 1.1 + boom + air) * 1.3)
    out[:64] *= np.linspace(0, 1, 64)
    return out.astype(np.float32)


def riser(dur, start_freq=260.0, top_freq=5200.0, intensity=1.0):
    """Rising noise + pitched sweep, loudest at the end (cut 15 ms before the end)."""
    t = _t(dur)
    u = t / dur
    out = np.zeros_like(t)
    bands = [(280.0, 700.0, 2.2), (700.0, 1600.0, 3.0), (1600.0, 3600.0, 3.8), (3600.0, 8200.0, 4.8), (8200.0, 13000.0, 6.0)]
    for (lo, hi, power) in bands:
        n = _filt(_noise(len(t)), 'bandpass', [lo, hi], 2)
        env = np.exp(-(1.0 - u) * power * 2.2) * u ** 1.3
        out += n * env * 0.55
    f = start_freq * (top_freq / start_freq) ** (u ** 1.4)
    phase = 2 * np.pi * np.cumsum(f) / SR
    vib = 1.0 + 0.004 * np.sin(2 * np.pi * (4.0 + 9.0 * u) * t)
    sweep = (np.sin(phase * vib) + 0.4 * np.sin(2 * phase)) * (u ** 2.4) * 0.22
    out = np.tanh((out + sweep) * (1.1 + 0.5 * u) * intensity)
    fade = max(1, int(0.02 * SR))
    out[-fade:] *= np.linspace(1, 0, fade)
    return out.astype(np.float32)


def downlifter(dur=2.2, intensity=1.0):
    t = _t(dur)
    u = t / dur
    n = _filt(_noise(len(t)), 'lowpass', 6500.0, 2)
    n2 = _filt(_noise(len(t)), 'bandpass', [1200.0, 5000.0], 2)
    env = (1.0 - u) ** 2.6
    tone = np.sin(2 * np.pi * np.cumsum(520.0 * (0.22 ** (u ** 1.3))) / SR) * env * 0.3
    out = (n * 0.35 + n2 * 0.4 * (1 - u)) * env + tone
    out[:64] *= np.linspace(0, 1, 64)
    return np.tanh(out * 1.1 * intensity).astype(np.float32)


def _sine_sub(dur=1.6, f0=88.0, f1=30.0):
    t = _t(dur)
    f = f1 + (f0 - f1) * np.exp(-t * 4.5)
    out = np.tanh(np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 2.1) * 1.6)
    return out.astype(np.float32)


class Mix:
    def __init__(self):
        self.buf = np.zeros((2, N), dtype=np.float64)

    def add(self, sig, beat, gain=1.0, pan=0.0):
        start = int(round(beat * SPB * SR))
        if start >= N:
            return
        sig = sig.astype(np.float64) * gain
        if start < 0:
            sig = sig[-start:]
            start = 0
        seg = sig[:max(0, N - start)]
        angle = (pan + 1.0) * 0.25 * np.pi
        gl, gr = np.cos(angle), np.sin(angle)
        self.buf[0, start:start + len(seg)] += seg * gl
        self.buf[1, start:start + len(seg)] += seg * gr

    def out(self):
        return self.buf.astype(np.float32)


def _gauss(v, center, width):
    return float(np.exp(-0.5 * ((v - center) / width) ** 2))


def base_kit():
    rng = np.random.default_rng(11)
    mx = Mix()
    kicks = []
    for bar in range(1, config.BARS + 1):
        for step, g in ((0, 1.0), (7, 0.62), (8, 0.86)):
            mx.add(kick_soft(), bt(bar, step), gain=0.92 * g)
            kicks.append((bt(bar, step), 0.75 * g))
        if bar % 4 == 0:
            mx.add(kick_soft(), bt(bar, 14), gain=0.5)
            kicks.append((bt(bar, 14), 0.4))
        for step, g in ((4, 0.8), (12, 0.86)):
            mx.add(snare(bright=0.95, decay=18.0, body=0.5), bt(bar, step), gain=g * 0.62)
        if bar % 2 == 0:
            mx.add(snare(bright=0.9, decay=24.0, body=0.4), bt(bar, 15), gain=0.2)
        for step in range(0, 16, 2):
            g = 0.5 if step % 4 == 0 else 0.32
            mx.add(hat_closed(), bt(bar, step), gain=g * 0.6, pan=0.12)
        for step in range(1, 16, 2):
            mx.add(shaker(), bt(bar, step), gain=0.32, pan=-0.22)
    for bar in (1, 17, 25):
        mx.add(crash(decay=2.7), bt(bar, 0), gain=0.5, pan=0.15)
    return mx.out(), kicks


def phase2_kit():
    mx = Mix()
    kicks = []
    for bar in range(1, config.BARS + 1):
        for step in (0, 4, 8, 12):
            mx.add(kick_hard(), bt(bar, step), gain=0.98)
            kicks.append((bt(bar, step), 1.0))
        if bar % 2 == 1:
            mx.add(kick_hard(), bt(bar, 6), gain=0.5)
            kicks.append((bt(bar, 6), 0.5))
        if bar % 4 == 2:
            mx.add(kick_hard(), bt(bar, 14), gain=0.55)
            kicks.append((bt(bar, 14), 0.5))
        for step in (4, 12):
            mx.add(snare(bright=1.08, decay=15.0, body=0.6), bt(bar, step), gain=0.72)
            mx.add(clap(), bt(bar, step), gain=0.5, pan=-0.05)
        for step in (7, 15):
            if (bar + step) % 2 == 0:
                mx.add(snare(bright=1.0, decay=26.0, body=0.35), bt(bar, step), gain=0.22, pan=0.1)
        for step in range(16):
            if step % 4 == 0:
                g = 0.5
            elif step % 2 == 0:
                g = 0.36
            else:
                g = 0.24
            mx.add(hat_closed(dur=0.045, decay=95.0), bt(bar, step), gain=g * 0.62, pan=0.16 if step % 2 else -0.1)
        mx.add(hat_open(), bt(bar, 10), gain=0.48, pan=-0.18)
        if bar % 2 == 0:
            mx.add(hat_open(), bt(bar, 14), gain=0.36, pan=0.2)
        if bar in (8, 16, 24, 32):
            for i, (step, f0, f1) in enumerate(((12, 210.0, 130.0), (13, 180.0, 110.0), (14, 150.0, 92.0), (15, 125.0, 78.0))):
                mx.add(tom(f0=f0, f1=f1), bt(bar, step), gain=0.62 + i * 0.04, pan=-0.3 + i * 0.2)
    for bar in (1, 9, 17, 25):
        mx.add(crash(decay=2.2), bt(bar, 0), gain=0.68, pan=0.12)
        mx.add(crash(decay=2.2), bt(bar, 0), gain=0.4, pan=-0.2)
    return mx.out(), kicks


def last_kit():
    mx = Mix()
    kicks = []
    for bar in range(1, config.BARS + 1):
        for step, g, p in ((0, 1.0, 0.0), (6, 0.66, -0.15), (8, 0.88, 0.08), (14, 0.74, -0.08)):
            mx.add(taiko(), bt(bar, step), gain=0.9 * g, pan=p)
            kicks.append((bt(bar, step), 0.9 * g))
        if bar % 4 == 0:
            for step in (0, 2, 4, 6, 8, 10, 12, 14):
                mx.add(kick_hard(), bt(bar, step), gain=0.55)
                kicks.append((bt(bar, step), 0.6))
        if bar in (8, 16, 24, 32):
            for i in range(8):
                mx.add(taiko(f0=132.0, f1=70.0, dur=0.42, decay=9.5, drive=1.6), bt(bar, 8 + i), gain=0.34 + i * 0.07, pan=-0.25 + i * 0.07)
            for step in range(0, 16, 2):
                mx.add(kick_hard(), bt(bar, step), gain=0.42)
                kicks.append((bt(bar, step), 0.5))
    for bar, g in ((1, 0.9), (9, 0.72), (17, 0.9), (25, 0.92)):
        mx.add(crash(decay=1.9, bright=1.1), bt(bar, 0), gain=g, pan=0.14)
        mx.add(crash(decay=2.4, bright=0.9), bt(bar, 0), gain=g * 0.55, pan=-0.22)
        mx.add(impact(noise_amt=0.65 if bar in (1, 17, 25) else 0.45), bt(bar, 0), gain=g * 0.85)
    for end_bar in (9, 17, 25, 33):
        start_beat = (end_bar - 3) * 4.0
        dur = 8.0 * SPB
        mx.add(riser(dur, intensity=1.0), start_beat, gain=0.62, pan=0.0)
    for bar in (1, 9, 17, 25):
        mx.add(downlifter(dur=2.4), bt(bar, 0) + 0.02, gain=0.5)
        mx.add(_sine_sub(), bt(bar, 0), gain=0.55)
    return mx.out(), kicks


def kick_times():
    _, k1 = base_kit()
    _, k2 = phase2_kit()
    _, k3 = last_kit()
    return k1, k2, k3


if __name__ == '__main__':
    import time
    t0 = time.time()
    for name, fn in (('base_kit', base_kit), ('phase2_kit', phase2_kit), ('last_kit', last_kit)):
        buf, kicks = fn()
        print('%-11s peak=%.3f rms=%.4f kicks=%d (%.1fs)' % (name, np.abs(buf).max(), np.sqrt(np.mean(buf ** 2)), len(kicks), time.time() - t0))