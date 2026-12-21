"""Zero-DAW offline music pipeline for 异变纪元：星穹钟楼.

Pure Python (numpy/scipy) synthesis + FFmpeg Vorbis encoding.
Outputs: assets/audio/bgm_l1.ogg, bgm_l2.ogg, bgm_l3.ogg, bgm_title.ogg,
stinger_phase.ogg, stinger_last.ogg, victory.ogg, defeat.ogg
"""
import os
import subprocess
import wave

import numpy as np
from scipy import signal

SR = 44100
BPM = 172.0
BEAT = 60.0 / BPM
BAR = BEAT * 4
BARS = 32
TOTAL = int(round(BARS * BAR * SR))

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "assets", "audio")
TMP = os.path.join(ROOT, "assets", "raw", "wav")
os.makedirs(OUT, exist_ok=True)
os.makedirs(TMP, exist_ok=True)


def hz(m):
    return 440.0 * (2.0 ** ((m - 69) / 12.0))


def saw(ph):
    return 2.0 * (ph - np.floor(ph)) - 1.0


def sq(ph):
    return np.sign(np.sin(2 * np.pi * ph))


def band(x, lo, hi, order=2):
    sos = signal.butter(order, [lo / (SR / 2), hi / (SR / 2)], "band", output="sos")
    return signal.sosfilt(sos, x)


def lowpass(x, fc, order=2):
    sos = signal.butter(order, fc / (SR / 2), "low", output="sos")
    return signal.sosfilt(sos, x)


def highpass(x, fc, order=2):
    sos = signal.butter(order, fc / (SR / 2), "high", output="sos")
    return signal.sosfilt(sos, x)


def env_asr(n, a, r, p=1.3):
    e = np.ones(n, dtype=np.float32)
    an = min(n, max(1, int(a * SR)))
    e[:an] = np.linspace(0, 1, an, endpoint=False)
    rn = min(n, max(1, int(r * SR)))
    e[-rn:] *= np.linspace(1, 0, rn) ** p
    return e


# ------------------------------------------------------------------ instruments
def inst_bell(f, dur=1.4, vel=1.0, decay=1.0, bright=1.0):
    n = int(dur * SR)
    t = np.arange(n) / SR
    out = np.zeros(n)
    for ratio, amp, dk in [(1.0, 1.0, 3.0), (2.0, 0.34, 4.6), (2.76, 0.26 * bright, 6.2),
                           (4.07, 0.13 * bright, 8.5), (5.4, 0.07 * bright, 11.0)]:
        out += amp * np.sin(2 * np.pi * f * ratio * t + ratio) * np.exp(-t * dk * decay)
    out *= np.clip(t / 0.0015, 0, 1) * np.clip((dur - t) / 0.03, 0, 1)
    return (out * vel * 0.42).astype(np.float32)


def inst_mbox(f, dur=0.7, vel=1.0):
    n = int(dur * SR)
    t = np.arange(n) / SR
    out = (np.sin(2 * np.pi * f * t) * np.exp(-t * 5.5)
           + 0.45 * np.sin(2 * np.pi * f * 2 * t) * np.exp(-t * 8.0)
           + 0.24 * np.sin(2 * np.pi * f * 3 * t) * np.exp(-t * 12.0)
           + 0.12 * np.sin(2 * np.pi * f * 4.2 * t) * np.exp(-t * 17.0))
    out *= np.clip(t / 0.001, 0, 1) * np.clip((dur - t) / 0.02, 0, 1)
    return (out * vel * 0.4).astype(np.float32)


def inst_pluck(f, dur=0.5, vel=1.0, decay=6.0):
    n = int(max(dur + 0.08, 0.2) * SR)
    t = np.arange(n) / SR
    out = np.zeros(n)
    for k in range(1, 16):
        fk = f * k
        if fk > SR * 0.45:
            break
        out += (1.0 / (k ** 0.9)) * np.sin(2 * np.pi * fk * t + 0.3 * k) * np.exp(-t * (decay + k * 0.6))
    out += 0.12 * np.sin(2 * np.pi * f * 3 * t) * np.exp(-t * 60)
    out *= np.clip(t / 0.001, 0, 1) * np.where(t > dur, np.exp(-(t - dur) * 28), 1.0)
    return (out * vel * 0.38).astype(np.float32)


def inst_piano(f, dur=0.6, vel=1.0):
    n = int((dur + 0.9) * SR)
    t = np.arange(n) / SR
    out = np.zeros(n)
    for k in range(1, 12):
        fk = f * k * (1 + 0.00035 * k * k)
        if fk > SR * 0.46:
            break
        amp = (1.0 / (k ** 1.35)) * (0.6 + 0.4 * np.exp(-t * (2 + k * 1.4)))
        out += amp * np.sin(2 * np.pi * fk * t + 0.4 * k) * np.exp(-t * (1.5 + 0.85 * k))
    out *= np.clip(t / 0.004, 0, 1) * np.where(t > dur, np.exp(-(t - dur) * 7), 1.0)
    return (out * vel * 0.5).astype(np.float32)


def inst_strings(f, dur, vel=0.8, attack=0.16, release=0.32, bright=2100, voices=5, detune=8.0):
    n = int((dur + release) * SR)
    t = np.arange(n) / SR
    out = np.zeros(n)
    for i in range(voices):
        c = 1 + (i - (voices - 1) / 2) * detune / 1200.0
        vib = 1 + 0.0022 * np.sin(2 * np.pi * (5.1 + i * 0.17) * t + i * 1.3) * np.clip((t - 0.12) / 0.25, 0, 1)
        ph = np.cumsum(f * c * vib / SR)
        out += saw(ph + i * 0.31) / voices
    out = lowpass(out, bright)
    env = env_asr(n, attack, release)
    env[:min(n, int(0.1 * SR))] *= np.linspace(1, 0.86, min(n, int(0.1 * SR)))
    return (out * env * vel * 0.36).astype(np.float32)


def inst_stacc(f, dur=0.1, vel=1.0):
    n = int((dur + 0.07) * SR)
    t = np.arange(n) / SR
    out = np.zeros(n)
    for i in range(4):
        out += saw(f * (1 + (i - 1.5) * 0.004) * t + i * 0.21) / 4
    out = lowpass(out, 3200)
    env = np.clip(t / 0.006, 0, 1) * np.exp(-t * 16) * np.where(t > dur, np.exp(-(t - dur) * 40), 1.0)
    return (out * env * vel * 0.32).astype(np.float32)


def inst_choir(f, dur, vel=0.7, vowel="ah", attack=0.22, release=0.45):
    n = int((dur + release) * SR)
    t = np.arange(n) / SR
    src = np.zeros(n)
    for i in range(6):
        c = 1 + (i - 2.5) * 0.0035
        vib = 1 + 0.005 * np.sin(2 * np.pi * (4.8 + i * 0.21) * t + i) * np.clip((t - 0.1) / 0.3, 0, 1)
        ph = np.cumsum(f * c * vib / SR)
        src += saw(ph + i * 0.41) / 6
    src += 0.06 * np.random.default_rng(int(f) % 9973).standard_normal(n)
    if vowel == "ah":
        fm = [(780, 130, 1.0), (1180, 160, 0.62), (2850, 260, 0.28), (3600, 320, 0.12)]
    elif vowel == "oh":
        fm = [(470, 110, 1.0), (830, 140, 0.55), (2830, 240, 0.2)]
    else:
        fm = [(320, 90, 0.7), (2200, 220, 0.8), (2950, 300, 0.35)]
    out = np.zeros(n)
    for fc, bw, amp in fm:
        out += band(src, max(60, fc - bw), fc + bw) * amp
    out = lowpass(out, 5200)
    env = env_asr(n, attack, release)
    return (out * env * vel * 0.7).astype(np.float32)


def inst_organ(f, dur, vel=0.8, release=0.12):
    n = int((dur + release) * SR)
    t = np.arange(n) / SR
    out = np.zeros(n)
    for h, a in [(0.5, 0.55), (1.0, 1.0), (1.5, 0.35), (2.0, 0.55), (3.0, 0.3), (4.0, 0.35), (6.0, 0.16), (8.0, 0.14)]:
        out += a * np.sin(2 * np.pi * f * h * t + 0.05 * np.sin(2 * np.pi * 6.2 * t))
    out += 0.08 * np.sin(2 * np.pi * f * 2 * t) * np.exp(-t * 60)
    out *= np.clip(t / 0.008, 0, 1) * np.where(t > dur, np.exp(-(t - dur) * 22), 1.0)
    return (out * vel * 0.2).astype(np.float32)


def inst_guitar(f, dur=0.12, vel=1.0, drive=5.5, chug=False):
    n = int((dur + 0.07) * SR)
    t = np.arange(n) / SR
    out = np.zeros(n)
    for det in (0.996, 1.0, 1.006):
        ph1 = f * det * t
        out += saw(ph1) + 0.55 * saw(2 * ph1) + 0.75 * saw(ph1 * 1.4983) + 0.35 * saw(2 * ph1 * 1.4983)
    out = np.tanh(out * drive * 0.3) / np.tanh(drive * 0.3)
    sos = signal.butter(2, [95 / (SR / 2), 3100 / (SR / 2)], "band", output="sos")
    out = signal.sosfilt(sos, out)
    env = np.clip(t / 0.004, 0, 1) * (0.55 + 0.45 * np.exp(-t * 10)) * np.where(t > dur, np.exp(-(t - dur) * 45), 1.0)
    if chug:
        env *= 0.85
    return (out * env * vel * 0.3).astype(np.float32)


def inst_bass(f, dur=0.16, vel=1.0, cutoff=460, drive=1.7):
    n = int((dur + 0.04) * SR)
    t = np.arange(n) / SR
    osc = saw(f * t) + 0.65 * saw(f * 0.5 * t) + 0.35 * saw(f * 1.004 * t)
    osc = np.tanh(osc * drive)
    out = lowpass(osc, cutoff)
    env = np.clip(t / 0.003, 0, 1) * (0.7 + 0.3 * np.exp(-t * 13)) * np.where(t > dur, np.exp(-(t - dur) * 42), 1.0)
    return (out * env * vel * 0.42).astype(np.float32)


def inst_reese(f, dur=0.2, vel=1.0):
    n = int((dur + 0.06) * SR)
    t = np.arange(n) / SR
    osc = saw(f * 0.997 * t) + saw(f * 1.0 * t) + saw(f * 1.006 * t) + 0.6 * np.sin(2 * np.pi * f * 0.5 * t)
    osc = np.tanh(osc * 1.5)
    out = lowpass(osc, 520) + 0.4 * lowpass(osc, 1400)
    env = np.clip(t / 0.005, 0, 1) * np.where(t > dur, np.exp(-(t - dur) * 30), 1.0)
    return (out * env * vel * 0.34).astype(np.float32)


def inst_lead(f, dur, vel=0.8):
    n = int((dur + 0.1) * SR)
    t = np.arange(n) / SR
    vib = 1 + 0.0045 * np.sin(2 * np.pi * 5.7 * t) * np.clip((t - 0.1) / 0.18, 0, 1)
    ph = np.cumsum(f * vib / SR)
    osc = 0.6 * saw(ph) + 0.35 * saw(ph * 1.004 + 0.3) + 0.3 * sq(ph * 0.5)
    out = lowpass(osc, 4800)
    env = np.clip(t / 0.008, 0, 1) * (0.8 + 0.2 * np.exp(-t * 9)) * np.where(t > dur, np.exp(-(t - dur) * 26), 1.0)
    return (out * env * vel * 0.3).astype(np.float32)


def inst_soprano(f, dur, vel=0.8):
    n = int((dur + 0.22) * SR)
    t = np.arange(n) / SR
    vib_depth = np.clip((t - 0.12) / 0.22, 0, 1) * 0.0065
    vib = 1 + vib_depth * np.sin(2 * np.pi * 6.1 * t + 0.6 * np.sin(2 * np.pi * 0.8 * t))
    ph = np.cumsum(f * vib / SR)
    src = np.sin(2 * np.pi * ph) + 0.4 * np.sin(4 * np.pi * ph) + 0.2 * np.sin(6 * np.pi * ph) + 0.35 * saw(ph)
    src += 0.03 * np.random.default_rng(int(f) % 7919).standard_normal(n)
    out = band(src, 760, 1500) * 0.9 + band(src, 2300, 3300) * 0.35 + band(src, 3500, 4600) * 0.12 + lowpass(src, 900) * 0.25
    out = lowpass(out, 6500)
    env = env_asr(n, 0.05, 0.2)
    return (out * env * vel * 0.52).astype(np.float32)


def inst_kick(vel=1.0):
    n = int(0.3 * SR)
    t = np.arange(n) / SR
    f = 48 + 112 * np.exp(-t * 30)
    ph = np.cumsum(f / SR)
    body = np.sin(2 * np.pi * ph) * np.exp(-t * 12) * np.clip(t / 0.002, 0, 1)
    click = np.random.default_rng(11).standard_normal(n) * np.exp(-t * 190) * 0.3
    out = np.tanh((body + click) * 1.9) * 0.62 * np.clip((0.3 - t) / 0.02, 0, 1)
    return (out * vel).astype(np.float32)


def inst_snare(vel=1.0):
    n = int(0.22 * SR)
    t = np.arange(n) / SR
    nz = signal.sosfilt(signal.butter(2, [1100 / (SR / 2), 6800 / (SR / 2)], "band", output="sos"), np.random.default_rng(7).standard_normal(n))
    nz = nz * np.exp(-t * 23)
    tone = np.sin(2 * np.pi * (180 + 45 * np.exp(-t * 40)) * t) * np.exp(-t * 26) * 0.55
    out = (nz * 0.55 + tone) * 0.7 * np.clip((0.22 - t) / 0.02, 0, 1)
    return (out * vel).astype(np.float32)


def inst_hat(open_=False, vel=1.0):
    dur = 0.24 if open_ else 0.055
    n = int(dur * SR)
    t = np.arange(n) / SR
    nz = signal.sosfilt(signal.butter(2, 7200 / (SR / 2), "high", output="sos"), np.random.default_rng(3 if open_ else 5).standard_normal(n))
    out = nz * np.exp(-t * (12 if open_ else 72)) * 0.5 * np.clip((dur - t) / 0.01, 0, 1)
    return (out * vel).astype(np.float32)


def inst_crash(vel=1.0, dur=1.8):
    n = int(dur * SR)
    t = np.arange(n) / SR
    nz = signal.sosfilt(signal.butter(2, 3800 / (SR / 2), "high", output="sos"), np.random.default_rng(21).standard_normal(n))
    met = np.sin(2 * np.pi * 5300 * t) + 0.6 * np.sin(2 * np.pi * 7100 * t + 1) + 0.4 * np.sin(2 * np.pi * 8900 * t + 2)
    out = (nz * 0.8 + met * 0.08) * np.exp(-t * 3.2) * 0.45 * np.clip((dur - t) / 0.08, 0, 1)
    return (out * vel).astype(np.float32)


def inst_taiko(vel=1.0):
    n = int(0.6 * SR)
    t = np.arange(n) / SR
    f = 52 + 95 * np.exp(-t * 22)
    ph = np.cumsum(f / SR)
    body = np.sin(2 * np.pi * ph) * np.exp(-t * 7)
    thump = np.random.default_rng(13).standard_normal(n) * np.exp(-t * 55) * 0.4
    out = np.tanh((body + thump) * 1.6) * 0.6 * np.clip((0.6 - t) / 0.03, 0, 1)
    return (out * vel).astype(np.float32)


def inst_click(f=1900, vel=1.0):
    n = int(0.06 * SR)
    t = np.arange(n) / SR
    out = np.sin(2 * np.pi * f * t) * np.exp(-t * 95) + 0.4 * np.sin(2 * np.pi * f * 2.3 * t) * np.exp(-t * 140)
    out += np.random.default_rng(int(f) % 31).standard_normal(n) * np.exp(-t * 220) * 0.25
    return (out * vel * 0.32).astype(np.float32)


def inst_sub(f, dur, vel=1.0):
    n = int(dur * SR)
    t = np.arange(n) / SR
    out = np.sin(2 * np.pi * f * t) * env_asr(n, 0.03, 0.15)
    return (out * vel * 0.3).astype(np.float32)


def inst_riser(dur=1.8, vel=1.0, f0=300, f1=7000):
    n = int(dur * SR)
    t = np.arange(n) / SR
    nz = np.random.default_rng(31).standard_normal(n)
    out = np.zeros(n)
    segs = 24
    for i in range(segs):
        a = int(i / segs * n)
        b = int((i + 1) / segs * n)
        fc = f0 * (f1 / f0) ** (i / (segs - 1))
        out[a:b] = band(nz[max(0, a - 2000):b], fc * 0.7, min(fc * 1.5, SR * 0.45))[-(b - a):]
    amp = (t / dur) ** 1.8
    out = out * amp * 0.5 * vel * np.clip((dur - t) / 0.02, 0, 1)
    return out.astype(np.float32)


# ------------------------------------------------------------------ mixing helpers
def place(bus, mono, t, pan=0.0, gain=1.0):
    N = bus.shape[1]
    s = int(round(t * SR)) % N
    L = len(mono)
    ang = (pan + 1) * np.pi / 4
    gl, gr = np.cos(ang) * gain, np.sin(ang) * gain
    end = s + L
    if end <= N:
        bus[0, s:end] += mono * gl
        bus[1, s:end] += mono * gr
    else:
        k = N - s
        bus[0, s:] += mono[:k] * gl
        bus[1, s:] += mono[:k] * gr
        bus[0, :L - k] += mono[k:] * gl
        bus[1, :L - k] += mono[k:] * gr


def wrap_place(bus, mono, t, pan=0.0, gain=1.0):
    place(bus, mono, t, pan, gain)


def make_ir(decay=3.0, length=1.9, damp=5200):
    m = int(length * SR)
    t = np.arange(m) / SR
    rng = np.random.default_rng(42)
    ir = np.zeros((2, m), dtype=np.float32)
    for c in range(2):
        x = rng.standard_normal(m) * np.exp(-t * decay)
        x = lowpass(x, damp)
        x[:int(0.015 * SR)] *= 0.15
        x /= (np.sqrt(np.sum(x ** 2)) + 1e-9)
        ir[c] = x.astype(np.float32)
    return ir


IR = make_ir()


def reverb(bus, amount=0.22):
    N = bus.shape[1]
    m = IR.shape[1]
    out = np.zeros_like(bus)
    for c in range(2):
        conv = signal.fftconvolve(bus[c], IR[c])
        y = conv[:N].copy()
        tail = conv[N:N + m - 1]
        y[:len(tail)] += tail
        out[c] = (y * amount).astype(np.float32)
    return out


def make_sidechain(kick_times, N, depth=0.5, decay=15.0, length=0.24):
    env = np.ones(N, dtype=np.float32)
    d = int(length * SR)
    t = np.arange(d) / SR
    dip = (1 - depth * np.exp(-t * decay)).astype(np.float32)
    for tk in kick_times:
        s = int(round(tk * SR)) % N
        e = s + d
        if e <= N:
            env[s:e] = np.minimum(env[s:e], dip)
        else:
            k = N - s
            env[s:] = np.minimum(env[s:], dip[:k])
            env[:e - N] = np.minimum(env[:e - N], dip[k:])
    return env


def master(x, target_rms, peak=0.92, air=3.5):
    x = x.astype(np.float64)
    x = x - x.mean(axis=1, keepdims=True)
    sos = signal.butter(2, 28 / (SR / 2), "high", output="sos")
    x = signal.sosfilt(sos, x, axis=1)
    x = x + (10 ** (air / 20) - 1) * signal.sosfilt(signal.butter(2, 2800 / (SR / 2), "high", output="sos"), x, axis=1)
    x = x - 0.18 * signal.sosfilt(signal.butter(2, 70 / (SR / 2), "low", output="sos"), x, axis=1)
    rms = np.sqrt(np.mean(x ** 2)) + 1e-9
    x *= target_rms / rms
    p = np.max(np.abs(x)) + 1e-9
    if p > peak * 0.85:
        x = np.tanh(x / p * 1.35) / np.tanh(1.35) * peak
    return x.astype(np.float32)


# ------------------------------------------------------------------ composition data
PROG = ["Dm", "Bb", "F", "C", "Dm", "Bb", "F", "C",
        "Gm", "Dm", "Bb", "A", "Gm", "Bb", "C", "A",
        "Bb", "C", "Dm", "Dm", "Bb", "C", "A", "A",
        "Dm", "Bb", "F", "C", "Gm", "Bb", "A", "A"]

CHORDS = {
    "Dm": dict(tri=[50, 53, 57], arp=[62, 65, 69, 74, 77], bass=38, gtr=50, pop=[50, 57, 62, 65, 69]),
    "Bb": dict(tri=[46, 50, 53], arp=[58, 62, 65, 70, 74], bass=34, gtr=46, pop=[46, 53, 58, 62, 65]),
    "F": dict(tri=[41, 45, 48], arp=[53, 57, 60, 65, 69], bass=41, gtr=41, pop=[41, 48, 53, 57, 60]),
    "C": dict(tri=[48, 52, 55], arp=[60, 64, 67, 72, 76], bass=36, gtr=48, pop=[48, 55, 60, 64, 67]),
    "Gm": dict(tri=[43, 46, 50], arp=[55, 58, 62, 67, 70], bass=31, gtr=43, pop=[43, 50, 55, 58, 62]),
    "A": dict(tri=[45, 49, 52], arp=[57, 61, 64, 69, 73], bass=33, gtr=45, pop=[45, 52, 57, 61, 64]),
}

MELODY = [
    (0, 0, 1, 69), (0, 1, 1, 74), (0, 2, 0.5, 76), (0, 2.5, 0.5, 77), (0, 3, 1, 76),
    (1, 0, 1.5, 74), (1, 1.5, 0.5, 72), (1, 2, 1, 70), (1, 3, 1, 69),
    (2, 0, 1, 72), (2, 1, 1, 77), (2, 2, 0.5, 79), (2, 2.5, 0.5, 81), (2, 3, 1, 79),
    (3, 0, 1.5, 76), (3, 1.5, 0.5, 74), (3, 2, 1, 72), (3, 3, 1, 67),
    (4, 0, 1, 69), (4, 1, 1, 74), (4, 2, 0.5, 77), (4, 2.5, 0.5, 76), (4, 3, 1, 74),
    (5, 0, 0.5, 70), (5, 0.5, 0.5, 74), (5, 1, 1, 77), (5, 2, 1, 76), (5, 3, 1, 74),
    (6, 0, 1, 67), (6, 1, 1, 70), (6, 2, 0.5, 74), (6, 2.5, 0.5, 72), (6, 3, 1, 70),
    (7, 0, 1, 69), (7, 1, 1, 73), (7, 2, 0.5, 76), (7, 2.5, 0.5, 77), (7, 3, 1, 76),
    (8, 0, 0.5, 74), (8, 0.5, 0.5, 79), (8, 1, 0.5, 81), (8, 1.5, 0.5, 82), (8, 2, 1, 81), (8, 3, 1, 79),
    (9, 0, 0.5, 77), (9, 0.5, 0.5, 76), (9, 1, 0.5, 74), (9, 1.5, 0.5, 76), (9, 2, 1, 77), (9, 3, 1, 81),
    (10, 0, 1, 82), (10, 1, 0.5, 81), (10, 1.5, 0.5, 79), (10, 2, 1, 77), (10, 3, 1, 74),
    (11, 0, 1.5, 76), (11, 1.5, 0.5, 73), (11, 2, 1, 69), (11, 3, 1, 73),
    (12, 0, 0.5, 74), (12, 0.5, 0.5, 79), (12, 1, 1, 82), (12, 2, 0.5, 81), (12, 2.5, 0.5, 79), (12, 3, 1, 77),
    (13, 0, 1, 77), (13, 1, 1, 74), (13, 2, 0.5, 70), (13, 2.5, 0.5, 74), (13, 3, 1, 77),
    (14, 0, 1, 79), (14, 1, 1, 76), (14, 2, 0.5, 72), (14, 2.5, 0.5, 76), (14, 3, 1, 79),
    (15, 0, 1, 81), (15, 1, 0.5, 79), (15, 1.5, 0.5, 76), (15, 2, 1, 73), (15, 3, 1, 69),
    (16, 0, 0.5, 74), (16, 0.5, 0.5, 77), (16, 1, 1, 82), (16, 2, 0.5, 81), (16, 2.5, 0.5, 79), (16, 3, 1, 77),
    (17, 0, 0.5, 76), (17, 0.5, 0.5, 79), (17, 1, 1, 84), (17, 2, 0.5, 82), (17, 2.5, 0.5, 81), (17, 3, 1, 79),
    (18, 0, 1, 81), (18, 1, 0.5, 77), (18, 1.5, 0.5, 76), (18, 2, 1, 74), (18, 3, 1, 77),
    (19, 0, 2, 74), (19, 2, 0.5, 76), (19, 2.5, 0.5, 77), (19, 3, 1, 81),
    (20, 0, 1, 82), (20, 1, 0.5, 81), (20, 1.5, 0.5, 79), (20, 2, 0.5, 77), (20, 2.5, 0.5, 79), (20, 3, 1, 81),
    (21, 0, 1, 79), (21, 1, 0.5, 76), (21, 1.5, 0.5, 77), (21, 2, 1, 79), (21, 3, 1, 84),
    (22, 0, 0.5, 81), (22, 0.5, 0.5, 79), (22, 1, 0.5, 77), (22, 1.5, 0.5, 76), (22, 2, 1, 73), (22, 3, 1, 76),
    (23, 0, 1, 69), (23, 1, 1, 73), (23, 2, 2, 76),
    (24, 0, 1, 86), (24, 1, 0.5, 81), (24, 1.5, 0.5, 77), (24, 2, 1, 81), (24, 3, 1, 74),
    (25, 0, 1, 82), (25, 1, 0.5, 77), (25, 1.5, 0.5, 74), (25, 2, 1, 77), (25, 3, 1, 70),
    (26, 0, 1, 81), (26, 1, 0.5, 77), (26, 1.5, 0.5, 72), (26, 2, 1, 77), (26, 3, 1, 81),
    (27, 0, 1, 79), (27, 1, 0.5, 76), (27, 1.5, 0.5, 72), (27, 2, 1, 76), (27, 3, 1, 79),
    (28, 0, 0.5, 79), (28, 0.5, 0.5, 81), (28, 1, 1, 82), (28, 2, 0.5, 86), (28, 2.5, 0.5, 84), (28, 3, 1, 82),
    (29, 0, 0.5, 81), (29, 0.5, 0.5, 82), (29, 1, 1, 84), (29, 2, 1, 82), (29, 3, 1, 81),
    (30, 0, 1, 79), (30, 1, 0.5, 77), (30, 1.5, 0.5, 76), (30, 2, 1, 73), (30, 3, 1, 76),
    (31, 0, 2, 81), (31, 2, 2, 81),
]

MBOX_PAT = [0, 2, 4, 2, 3, 2, 4, 2, 0, 2, 4, 3, 2, 4, 2, 1]
ACCENTS = {0, 3, 6, 8, 11, 14}


def bar_t(b, beat=0.0):
    return b * BAR + beat * BEAT


# ------------------------------------------------------------------ layer 1
def build_layer1():
    N = TOTAL
    drums = np.zeros((2, N), np.float32)
    pad = np.zeros((2, N), np.float32)
    keys = np.zeros((2, N), np.float32)
    bass = np.zeros((2, N), np.float32)

    for b in range(BARS):
        ch = CHORDS[PROG[b]]
        # tick-tock clock
        for bt in range(4):
            f = 2100 if bt % 2 == 0 else 1450
            place(drums, inst_click(f, 0.9 if bt == 0 else 0.55), bar_t(b, bt), pan=(-0.3 if bt % 2 else 0.3), gain=0.55)
        # music box 16th arpeggio
        arp = [m + 12 for m in ch["arp"]]
        for i in range(16):
            note = arp[MBOX_PAT[i]]
            v = 0.52 if i in ACCENTS else 0.3
            place(keys, inst_mbox(hz(note), 0.5, v), bar_t(b) + i * BEAT / 4, pan=0.3, gain=0.62)
        # harpsichord bass + broken chords
        place(keys, inst_pluck(hz(ch["tri"][0] - 12), 0.55, 0.95, 5.5), bar_t(b), pan=-0.25, gain=0.52)
        seq = [0, 1, 2, 1, 0, 1, 2, 3]
        for i in range(8):
            idx = seq[i]
            m = ch["tri"][idx % 3] + (12 if idx == 3 else 0)
            place(keys, inst_pluck(hz(m), 0.2, 0.5 if i % 2 == 0 else 0.36, 8), bar_t(b, i * 0.5), pan=-0.15, gain=0.5)
        # strings pad
        for i, m in enumerate(ch["tri"] + [ch["tri"][0] + 12]):
            place(pad, inst_strings(hz(m), BAR * 0.96, 0.5, 0.2, 0.3, bright=1150, voices=4), bar_t(b), pan=(-0.5 + i * 0.33), gain=0.62)
        place(pad, inst_strings(hz(ch["tri"][0] - 12), BAR * 0.96, 0.5, 0.2, 0.3, bright=600, voices=3), bar_t(b), pan=0, gain=0.5)
        # soft sub
        place(bass, inst_sub(hz(ch["bass"]), BAR * 0.92, 0.8), bar_t(b), gain=1.0)
        place(bass, inst_bass(hz(ch["bass"] + 12), 0.5, 0.45, cutoff=260), bar_t(b, 2), gain=0.8)
    # piano melody
    for (b, bt, d, m) in MELODY:
        place(keys, inst_piano(hz(m), max(0.12, d * BEAT * 0.92), 0.62), bar_t(b, bt), pan=-0.1, gain=0.62)

    send = keys * 0.9 + pad * 0.8
    mix = drums * 0.8 + pad * 0.7 + keys * 0.95 + bass * 0.75 + reverb(send, 0.26)
    return master(mix, 0.058, air=3.0)


# ------------------------------------------------------------------ layer 2
def build_layer2():
    N = TOTAL
    drums = np.zeros((2, N), np.float32)
    bass = np.zeros((2, N), np.float32)
    gtr = np.zeros((2, N), np.float32)
    lead = np.zeros((2, N), np.float32)
    pad = np.zeros((2, N), np.float32)
    arp = np.zeros((2, N), np.float32)
    kick_times = []

    for b in range(BARS):
        ch = CHORDS[PROG[b]]
        # kicks
        kb = [0, 1, 2, 3] + ([3.5] if b % 2 == 1 and b % 8 != 7 else [])
        for bt in kb:
            tk = bar_t(b, bt)
            kick_times.append(tk)
            place(drums, inst_kick(1.0), tk, gain=0.95)
        # snare
        for bt in (1, 3):
            place(drums, inst_snare(1.0), bar_t(b, bt), gain=0.62, pan=0.05)
        # hats 16ths
        hpat = [0.62, 0.26, 0.46, 0.26]
        for i in range(16):
            if i % 4 == 2 and b % 2 == 1:
                continue
            place(drums, inst_hat(False, hpat[i % 4]), bar_t(b) + i * BEAT / 4, pan=0.32, gain=0.42)
        if b % 2 == 0:
            place(drums, inst_hat(True, 0.8), bar_t(b, 3.5), pan=0.25, gain=0.42)
        # fills
        if b % 8 == 7:
            for i in range(4):
                place(drums, inst_snare(0.6 + i * 0.12), bar_t(b, 3 + i * 0.25), gain=0.6, pan=-0.1 + i * 0.07)
        if b in (0, 8, 16, 24):
            place(drums, inst_crash(0.95), bar_t(b), pan=-0.2, gain=0.62)
        # bass 16ths
        bpat = [0, 0, 12, 0, 0, 12, 0, 7, 0, 0, 12, 0, 0, 12, 7, 12]
        broot = ch["bass"] + 12
        for i in range(16):
            v = 1.0 if i % 4 == 0 else (0.72 if i % 2 == 0 else 0.55)
            place(bass, inst_bass(hz(broot + bpat[i]), BEAT / 4 * 0.72, v, cutoff=520), bar_t(b) + i * BEAT / 4, gain=0.8)
        place(bass, inst_sub(hz(ch["bass"]), BAR, 0.85), bar_t(b), gain=0.8)
        # guitar power chords 8ths
        for i in range(8):
            v = 1.0 if i % 2 == 0 else 0.6
            place(gtr, inst_guitar(hz(ch["gtr"]), 0.1, v, 5.0, chug=(i % 2 == 1)), bar_t(b, i * 0.5), pan=-0.42, gain=0.62)
            place(gtr, inst_guitar(hz(ch["gtr"]), 0.1, v, 5.0, chug=(i % 2 == 1)), bar_t(b, i * 0.5), pan=0.42, gain=0.45)
        # strings staccato 16ths
        for i in range(16):
            m = ch["arp"][(i * 2) % 5] + (12 if i % 4 == 2 else 0)
            place(gtr, inst_stacc(hz(m), 0.08, 0.8 if i % 4 == 0 else 0.5), bar_t(b) + i * BEAT / 4, pan=0.2, gain=0.5)
        # choir pad oh
        for i, m in enumerate(ch["tri"] + [ch["tri"][0] + 12]):
            c = inst_choir(hz(m), BAR * 0.95, 0.45, "oh", 0.2, 0.3)
            place(pad, c, bar_t(b), pan=-0.5 + i * 0.33, gain=0.55)
            place(pad, c, bar_t(b), pan=0.5 - i * 0.33, gain=0.4)
        # synth arp 16ths
        arpn = [m + 12 for m in ch["arp"]]
        apat = [0, 1, 2, 3, 4, 3, 2, 1, 0, 1, 2, 3, 4, 3, 2, 1]
        for i in range(16):
            place(arp, inst_lead(hz(arpn[apat[i]]), BEAT / 4 * 0.8, 0.3), bar_t(b) + i * BEAT / 4, pan=0.5, gain=0.34)

    for (b, bt, d, m) in MELODY:
        place(lead, inst_lead(hz(m), max(0.14, d * BEAT * 0.9), 0.85), bar_t(b, bt), pan=-0.05, gain=0.75)

    sc = make_sidechain(kick_times, N, depth=0.42, decay=14.0)
    bass *= sc[None, :]
    pad *= (0.55 + 0.45 * sc)[None, :]
    gtr *= (0.65 + 0.35 * sc)[None, :]
    send = lead * 0.85 + pad * 0.7 + arp * 0.8 + gtr * 0.35
    mix = drums * 0.9 + bass * 0.95 + gtr * 0.85 + lead * 0.95 + pad * 0.72 + arp * 0.6 + reverb(send, 0.2)
    return master(mix, 0.098, air=4.5)


# ------------------------------------------------------------------ layer 3
def build_layer3():
    N = TOTAL
    choir = np.zeros((2, N), np.float32)
    organ = np.zeros((2, N), np.float32)
    sop = np.zeros((2, N), np.float32)
    taiko = np.zeros((2, N), np.float32)
    heavy = np.zeros((2, N), np.float32)
    bells = np.zeros((2, N), np.float32)
    fx = np.zeros((2, N), np.float32)

    for b in range(BARS):
        ch = CHORDS[PROG[b]]
        # choir ah big chords
        for i, m in enumerate(ch["tri"] + [ch["tri"][0] + 12, ch["tri"][2] + 12]):
            c = inst_choir(hz(m), BAR * 0.97, 0.62, "ah", 0.16, 0.28)
            place(choir, c, bar_t(b), pan=-0.6 + i * 0.3, gain=0.62)
            place(choir, c, bar_t(b) + 0.012, pan=0.6 - i * 0.3, gain=0.5)
        # organ
        for i, m in enumerate([ch["tri"][0] - 12] + ch["tri"] + [ch["tri"][0] + 12]):
            place(organ, inst_organ(hz(m), BAR * 0.96, 0.55), bar_t(b), pan=(-0.35 + i * 0.24), gain=0.55)
        # taiko
        for bt, v in [(0, 1.0), (2.5, 0.72)]:
            place(taiko, inst_taiko(v), bar_t(b, bt), pan=-0.15, gain=0.85)
        if b % 8 == 7:
            for i in range(6):
                place(taiko, inst_taiko(0.6 + i * 0.08), bar_t(b, 3 + i * 0.165), pan=0.2 - i * 0.07, gain=0.8)
        # heavy reese bass 8ths
        for i in range(8):
            m = ch["bass"] + 12 + (12 if i in (2, 5, 7) else 0)
            place(heavy, inst_reese(hz(m), BEAT * 0.42, 0.85 if i % 2 == 0 else 0.6), bar_t(b, i * 0.5), gain=0.7)
        # double-time guitar chugs
        for i in range(16):
            v = 0.9 if i % 4 == 0 else 0.45
            place(heavy, inst_guitar(hz(ch["gtr"]), 0.07, v, 7.0, chug=True), bar_t(b) + i * BEAT / 4, pan=0.4, gain=0.5)
            place(heavy, inst_guitar(hz(ch["gtr"]), 0.07, v, 7.0, chug=True), bar_t(b) + i * BEAT / 4, pan=-0.4, gain=0.4)
        # crashes
        if b % 4 == 0:
            place(fx, inst_crash(0.9, 1.9), bar_t(b), pan=0.15, gain=0.6)
        if b % 8 == 7:
            for i in range(8):
                place(taiko, inst_snare(0.5 + i * 0.06), bar_t(b, 3 + i * 0.125), gain=0.35)
        # bell tolls
        if b in (0, 8, 16, 24):
            place(bells, inst_bell(hz(ch["tri"][0]), 3.4, 0.95, decay=0.32), bar_t(b), pan=0, gain=0.7)

    for (b, bt, d, m) in MELODY:
        place(sop, inst_soprano(hz(m), max(0.16, d * BEAT * 0.92), 0.85), bar_t(b, bt), pan=0.1, gain=0.72)
        if b >= 16:
            place(choir, inst_choir(hz(m - 12), max(0.16, d * BEAT * 0.9), 0.5, "ah", 0.06, 0.12), bar_t(b, bt), pan=-0.25, gain=0.45)

    send = choir * 0.95 + organ * 0.7 + sop * 0.9 + bells * 0.8
    mix = choir * 0.95 + organ * 0.72 + sop * 0.95 + taiko * 0.95 + heavy * 0.82 + bells * 0.8 + fx * 0.7 + reverb(send, 0.28)
    return master(mix, 0.084, air=4.0)


# ------------------------------------------------------------------ extra cues
def save_cue(name, x, fade_out=True):
    x = x.astype(np.float32)
    p = np.max(np.abs(x)) + 1e-9
    if p > 0.92:
        x = x / p * 0.92
    if fade_out:
        n = x.shape[1]
        f = int(0.6 * SR)
        x[:, -f:] *= np.linspace(1, 0, f, dtype=np.float32) ** 1.5
    write_wav(os.path.join(TMP, name + ".wav"), x)


def write_wav(path, x):
    y = np.clip(x.T, -1, 1)
    data = (y * 32767).astype("<i2").tobytes()
    with wave.open(path, "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(data)


def build_title():
    bpm = 132.0
    beat = 60.0 / bpm
    bar = beat * 3
    bars = 12
    n_total = int(round(bars * bar * SR))
    keys = np.zeros((2, n_total), np.float32)
    pad = np.zeros((2, n_total), np.float32)
    bass = np.zeros((2, n_total), np.float32)
    perc = np.zeros((2, n_total), np.float32)
    prog = ["Dm", "Bb", "F", "C", "Dm", "Gm", "Bb", "A", "Dm", "Bb", "Gm", "A"]
    mel = [
        (0, 0, 1, 69), (0, 1, 1, 74), (0, 2, 1, 77),
        (1, 0, 1, 74), (1, 1, 1, 77), (1, 2, 1, 70),
        (2, 0, 1, 72), (2, 1, 1, 77), (2, 2, 1, 81),
        (3, 0, 2, 79), (3, 2, 1, 76),
        (4, 0, 1, 74), (4, 1, 1, 77), (4, 2, 1, 81),
        (5, 0, 1.5, 79), (5, 1.5, 0.5, 77), (5, 2, 1, 74),
        (6, 0, 1, 70), (6, 1, 1, 74), (6, 2, 1, 77),
        (7, 0, 1, 76), (7, 1, 1, 73), (7, 2, 1, 69),
        (8, 0, 1, 86), (8, 1, 1, 81), (8, 2, 1, 77),
        (9, 0, 1, 82), (9, 1, 1, 77), (9, 2, 1, 74),
        (10, 0, 1, 79), (10, 1, 1, 74), (10, 2, 1, 70),
        (11, 0, 1.5, 69), (11, 1.5, 0.5, 73), (11, 2, 1, 76),
    ]
    for b in range(bars):
        ch = CHORDS[prog[b]]
        t0 = b * bar
        for bt in range(3):
            f = 2000 if bt % 2 == 0 else 1400
            place(perc, inst_click(f, 0.6), t0 + bt * beat, pan=(0.3 if bt % 2 == 0 else -0.3), gain=0.5)
            place(keys, inst_mbox(hz(ch["arp"][bt % 5] + 12), 0.6, 0.35), t0 + bt * beat, pan=0.3, gain=0.55)
            place(keys, inst_mbox(hz(ch["arp"][(bt + 2) % 5] + 12), 0.45, 0.26), t0 + bt * beat + beat / 2, pan=-0.25, gain=0.5)
        for i, m in enumerate(ch["tri"] + [ch["tri"][0] + 12]):
            place(pad, inst_strings(hz(m), bar * 0.95, 0.45, 0.35, 0.45, bright=1250, voices=4), t0, pan=(-0.45 + i * 0.3), gain=0.58)
        place(bass, inst_sub(hz(ch["bass"]), bar * 0.9, 0.75), t0, gain=0.8)
        place(keys, inst_piano(hz(ch["tri"][0]), bar * 0.8, 0.32), t0, pan=-0.2, gain=0.5)
        if b % 3 == 0:
            place(perc, inst_bell(hz(ch["tri"][0] + 24), 2.2, 0.35, decay=0.6), t0, pan=0.1, gain=0.5)
    for (b, bt, d, m) in mel:
        t0 = b * bar + bt * beat
        place(keys, inst_mbox(hz(m), max(0.25, d * beat * 0.95), 0.62), t0, pan=0.05, gain=0.85)
        place(keys, inst_piano(hz(m - 12), max(0.25, d * beat * 0.9), 0.34), t0, pan=-0.15, gain=0.6)
    mix = perc * 0.6 + pad * 0.7 + keys * 0.95 + bass * 0.7 + reverb(keys * 0.8 + pad * 0.6, 0.3)
    mix = master(mix, 0.055, air=3.0)
    save_cue("bgm_title", mix, fade_out=False)


def build_stingers():
    # phase transition
    dur = 3.4
    n = int(dur * SR)
    buf = np.zeros((2, n), np.float32)
    place(buf, inst_riser(1.7, 0.9), 0.0, gain=0.8)
    place(buf, inst_crash(1.0, 2.2), 1.68, gain=0.8)
    place(buf, inst_bell(hz(50), 1.8, 1.0, 0.8), 1.68, pan=-0.15, gain=0.9)
    place(buf, inst_bell(hz(62), 1.8, 0.8, 0.8), 1.68, pan=0.2, gain=0.8)
    place(buf, inst_taiko(1.0), 1.68, gain=1.0)
    for i, m in enumerate([50, 57, 62, 65]):
        place(buf, inst_choir(hz(m), 1.3, 0.6, "ah", 0.12, 0.5), 1.68, pan=-0.5 + i * 0.33, gain=0.6)
    save_cue("stinger_phase", buf)

    # last spell entrance
    dur = 3.8
    n = int(dur * SR)
    buf = np.zeros((2, n), np.float32)
    place(buf, inst_riser(1.5, 1.0, f0=200, f1=8000), 0.0, gain=0.85)
    place(buf, inst_crash(1.0, 2.4), 1.48, gain=0.95)
    place(buf, inst_taiko(1.0), 1.48, gain=1.1)
    place(buf, inst_taiko(0.9), 1.7, gain=0.9)
    place(buf, inst_bell(hz(38), 2.3, 1.0, 1.1), 1.48, gain=1.0)
    for i, m in enumerate([38, 50, 57, 62, 65, 69, 74]):
        place(buf, inst_organ(hz(m), 2.0, 0.6), 1.48, pan=-0.4 + i * 0.13, gain=0.55)
        place(buf, inst_choir(hz(m + 12), 2.0, 0.65, "ah", 0.1, 0.9), 1.48, pan=0.4 - i * 0.13, gain=0.55)
    # sub drop
    nn = int(1.4 * SR)
    t = np.arange(nn) / SR
    f = 70 * np.exp(-t * 2.6) + 28
    sub = np.sin(2 * np.pi * np.cumsum(f / SR)) * np.exp(-t * 2.2) * 0.6
    place(buf, sub.astype(np.float32), 1.48, gain=0.8)
    save_cue("stinger_last", buf)

    # victory (D major resolution)
    dur = 6.0
    n = int(dur * SR)
    buf = np.zeros((2, n), np.float32)
    notes = [50, 57, 62, 66, 69, 74, 78, 81, 86]
    for i, m in enumerate(notes):
        place(buf, inst_mbox(hz(m), 2.4, 0.6 - i * 0.04), 0.12 + i * 0.13, pan=-0.4 + i * 0.1, gain=0.75)
        place(buf, inst_bell(hz(m), 2.0, 0.4, decay=0.7), 0.12 + i * 0.13, pan=0.4 - i * 0.1, gain=0.55)
    for i, m in enumerate([38, 50, 57, 62, 66, 69]):
        place(buf, inst_strings(hz(m), 3.0, 0.55, 0.4, 1.0, bright=2400, voices=5), 0.2, pan=-0.5 + i * 0.2, gain=0.62)
        place(buf, inst_choir(hz(m + 12), 2.6, 0.5, "oh", 0.35, 1.2), 0.35, pan=0.4 - i * 0.16, gain=0.5)
    place(buf, inst_taiko(0.8), 0.05, gain=0.7)
    place(buf, inst_crash(0.7, 2.4), 0.05, gain=0.6)
    place(buf, inst_bell(hz(74), 2.8, 0.7, 0.6), 1.65, gain=0.7)
    save_cue("victory", buf)

    # defeat
    dur = 5.0
    n = int(dur * SR)
    buf = np.zeros((2, n), np.float32)
    seq = [(0.1, 62), (0.9, 58), (1.7, 57), (2.5, 50)]
    for t0, m in seq:
        place(buf, inst_piano(hz(m), 1.6, 0.7), t0, pan=-0.1, gain=0.8)
        place(buf, inst_bell(hz(m), 2.2, 0.4, decay=0.6), t0, pan=0.2, gain=0.6)
    for m in [38, 45, 50]:
        place(buf, inst_strings(hz(m), 4.0, 0.5, 0.6, 1.0, bright=700, voices=4), 0.0, pan=0, gain=0.55)
    save_cue("defeat", buf)


ENCODE = [
    ("bgm_l1", "bgm_l1.ogg", "128k"),
    ("bgm_l2", "bgm_l2.ogg", "128k"),
    ("bgm_l3", "bgm_l3.ogg", "128k"),
    ("bgm_title", "bgm_title.ogg", "112k"),
    ("stinger_phase", "stinger_phase.ogg", "128k"),
    ("stinger_last", "stinger_last.ogg", "128k"),
    ("victory", "victory.ogg", "112k"),
    ("defeat", "defeat.ogg", "112k"),
]


def encode_all(names=None):
    for stem, out, br in ENCODE:
        if names and stem not in names:
            continue
        wav = os.path.join(TMP, stem + ".wav")
        ogg = os.path.join(OUT, out)
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", wav, "-c:a", "libvorbis", "-b:a", br, ogg], check=True)
        print(out, round(os.path.getsize(ogg) / 1024), "KB")


if __name__ == "__main__":
    import sys
    which = sys.argv[1] if len(sys.argv) > 1 else "all"
    if which in ("all", "layers"):
        l1, l2, l3 = build_layer1(), build_layer2(), build_layer3()
        s = l1 + l2 + l3
        pk = float(np.max(np.abs(s)))
        print("sum peak", round(pk, 3), "rms", [round(float(np.sqrt(np.mean(l ** 2))), 4) for l in (l1, l2, l3)])
        if pk > 0.97:
            k = 0.97 / pk
            l1, l2, l3 = l1 * k, l2 * k, l3 * k
            print("scaled layers by", round(k, 3))
        save_cue("bgm_l1", l1, fade_out=False)
        save_cue("bgm_l2", l2, fade_out=False)
        save_cue("bgm_l3", l3, fade_out=False)
    if which in ("all", "title"):
        build_title()
    if which in ("all", "stingers"):
        build_stingers()
    encode_all()