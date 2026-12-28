"""Stem mixing, sidechain ducking, shared reverb bus, loop folding, mastering & export."""
import json
import subprocess
import sys
from pathlib import Path

import numpy as np
import soundfile as sf
from pedalboard import HighpassFilter, LowpassFilter, HighShelfFilter, PeakFilter, Reverb, Pedalboard, Compressor

import config

SR = config.SR
N_LOOP = config.N_LOOP
N_TAIL = config.N_TAIL
N_RENDER = config.N_RENDER

# id, stem, target active RMS (dBFS), lowcut Hz, highcut Hz, pan, reverb send, sidechain duck depth
TRACKS = [
    ('piano_rh', 1, -20.0, 45, 16000, -0.10, 0.20, 0.00),
    ('piano_lh', 1, -22.5, 38, 9000, 0.14, 0.14, 0.00),
    ('harpsichord', 1, -25.5, 180, 11000, 0.38, 0.22, 0.00),
    ('strings_mid', 1, -22.5, 110, 9000, -0.20, 0.34, 0.22),
    ('strings_high', 1, -25.0, 180, 11000, 0.22, 0.40, 0.15),
    ('harp', 1, -24.0, 70, 13000, -0.34, 0.36, 0.00),
    ('celesta', 1, -27.0, 350, 15000, 0.30, 0.42, 0.00),
    ('bass_synth', 1, -19.0, 32, 3400, 0.00, 0.03, 0.45),
    ('base_kit', 1, -20.5, 28, 17000, 0.00, 0.08, 0.00),
    ('choir', 2, -22.0, 140, 8500, 0.05, 0.42, 0.20),
    ('lead', 2, -17.0, 220, 14000, 0.00, 0.26, 0.12),
    ('flute', 2, -24.5, 320, 13000, -0.25, 0.36, 0.00),
    ('timpani', 2, -21.5, 28, 5000, 0.10, 0.30, 0.00),
    ('brass', 2, -23.0, 80, 9000, 0.14, 0.30, 0.20),
    ('arp_soft', 2, -25.0, 260, 12000, 0.00, 0.30, 0.20),
    ('phase2_kit', 2, -19.0, 28, 18000, 0.00, 0.07, 0.00),
    ('lead2', 3, -19.5, 400, 15000, 0.12, 0.30, 0.10),
    ('organ', 3, -22.5, 55, 7000, -0.12, 0.34, 0.15),
    ('bell_run', 3, -26.0, 600, 15000, -0.28, 0.40, 0.00),
    ('strings_ostinato', 3, -22.5, 200, 10000, 0.28, 0.28, 0.18),
    ('choir_high', 3, -24.0, 220, 11000, 0.00, 0.46, 0.15),
    ('piano_trem', 3, -23.0, 180, 13000, -0.20, 0.26, 0.00),
    ('arp_bright', 3, -25.0, 400, 14000, 0.00, 0.30, 0.18),
    ('last_kit', 3, -16.5, 26, 18000, 0.00, 0.10, 0.00),
]


def active_rms_db(x, frame=4096, hop=2048, floor_db=-28.0):
    mono = np.sqrt(np.mean(x.astype(np.float64) ** 2, axis=0))
    n = mono.shape[0]
    starts = np.arange(0, n - frame, hop)
    if len(starts) == 0:
        return -120.0
    idx = starts[:, None] + np.arange(frame)[None, :]
    fr = np.sqrt(np.mean(mono[idx] ** 2, axis=1))
    thr = fr.max() * 10 ** (floor_db / 20.0)
    act = fr[fr > thr]
    if len(act) == 0:
        return -120.0
    return 20.0 * np.log10(np.sqrt(np.mean(act ** 2)) + 1e-12)


def duck_env(kicks, depth, length):
    if depth <= 0 or not kicks:
        return None
    env = np.ones(length, dtype=np.float64)
    attack = int(0.005 * SR)
    rel = 0.095
    L = int(0.30 * SR)
    k = np.arange(L)
    shape = np.minimum(k / max(1, attack), 1.0) * np.exp(-k / (rel * SR))
    for t, strength in kicks:
        s = int(round(t * SR))
        if s >= length:
            continue
        e = env[s:s + L]
        env[s:s + L] = np.minimum(e, 1.0 - depth * float(strength) * shape[:len(e)])
    return env


def fold_loop(x):
    out = x[:, :N_LOOP].astype(np.float64).copy()
    out[:, :N_TAIL] += x[:, N_LOOP:N_LOOP + N_TAIL]
    return out


def rms_db(x):
    return 20.0 * np.log10(np.sqrt(np.mean(np.asarray(x, dtype=np.float64) ** 2)) + 1e-12)


def load_kicks():
    with open(config.BUILD / 'kicks.json') as f:
        return json.load(f)


def mix(verbose=True):
    config.ensure_dirs()
    kicks = load_kicks()
    kick_for_stem = {1: kicks['base_kit'], 2: kicks['phase2_kit'], 3: kicks['last_kit']}
    dry = {1: np.zeros((2, N_RENDER)), 2: np.zeros((2, N_RENDER)), 3: np.zeros((2, N_RENDER))}
    send = np.zeros((2, N_RENDER))
    stats = {}
    for (pid, stem, target, lo, hi, pan, rev, duck) in TRACKS:
        wav = config.WAV_DIR / ('%s.wav' % pid)
        if not wav.exists():
            raise RuntimeError('missing rendered track %s' % wav)
        x, sr = sf.read(str(wav), always_2d=True, dtype='float32')
        x = x[:, :2].T.astype(np.float32)
        if x.shape[1] < N_RENDER:
            x = np.concatenate([x, np.zeros((2, N_RENDER - x.shape[1]), dtype=np.float32)], axis=1)
        x = x[:, :N_RENDER]
        if float(np.abs(x).max()) < 1e-6:
            print('[mix] WARNING silent track %s' % pid)
            stats[pid] = {'silent': True}
            continue
        board = Pedalboard([HighpassFilter(lo), LowpassFilter(hi)])
        x = board(x, SR)
        before = active_rms_db(x)
        gain = 10 ** ((target - before) / 20.0)
        x = x * gain
        # stereo balance pan
        if pan > 0:
            x[0] *= (1.0 - pan)
        elif pan < 0:
            x[1] *= (1.0 + pan)
        env = duck_env(kick_for_stem[stem], duck, N_RENDER)
        if env is not None:
            x = x * env[None, :].astype(np.float32)
        send += x.astype(np.float64) * rev
        dry[stem] += x.astype(np.float64)
        stats[pid] = {'stem': stem, 'active_rms_in': round(before, 2), 'gain_db': round(20 * np.log10(gain), 2),
                      'peak_after': round(float(np.abs(x).max()), 3), 'target': target}

    # shared reverb bus
    rev_in = (send / max(1e-6, np.abs(send).max()) * 0.5).astype(np.float32)
    rev_plug = Pedalboard([HighpassFilter(180.0), Reverb(room_size=0.78, damping=0.42, wet_level=1.0, dry_level=0.0, width=1.0)])
    wet = rev_plug(rev_in, SR).astype(np.float64)
    wet *= (np.abs(send).max() / 0.5) * 0.95
    fade = int(0.4 * SR)
    wet[:, -fade:] *= np.linspace(1.0, 0.0, fade)[None, :]
    if verbose:
        print('[mix] reverb send peak=%.3f  wet tail decay: @loop=%.1f dB  +1s=%.1f dB  +3s=%.1f dB' % (
            float(np.abs(send).max()), rms_db(wet[:, N_LOOP - SR:N_LOOP]), rms_db(wet[:, N_LOOP + SR // 2:N_LOOP + 3 * SR // 2]),
            rms_db(wet[:, N_LOOP + 3 * SR:N_LOOP + N_TAIL])))

    stems = {}
    for s in (1, 2, 3):
        stems[s] = dry[s] + wet * 0.16

    layered = stems[1] + stems[2] + stems[3]
    # loop fold (wrap-add of tails) then common gain
    folded = {s: fold_loop(stems[s]) for s in (1, 2, 3)}
    # shared linear master EQ (commutes with stem summation, so stems remain mix-compatible)
    master_eq = Pedalboard([HighShelfFilter(cutoff_frequency_hz=6500.0, gain_db=3.5), PeakFilter(cutoff_frequency_hz=320.0, gain_db=-1.5, q=0.9)])
    for s in (1, 2, 3):
        folded[s] = master_eq(folded[s].astype(np.float32), SR).astype(np.float64)
    full_loop = sum(folded.values())
    pk = float(np.abs(full_loop).max())
    target_rms = 10 ** (-13.5 / 20.0)
    cur_rms = float(np.sqrt(np.mean(full_loop ** 2)))
    g_rms = target_rms / (cur_rms + 1e-12)
    g_pk = 0.93 / (pk + 1e-12)
    g = min(g_rms, g_pk)
    for s in (1, 2, 3):
        folded[s] *= g
    full_loop *= g
    if verbose:
        print('[mix] pre-master peak=%.3f rms=%.2f dB  g_rms=%.2f dB  g_peak=%.2f dB  -> common gain %.2f dB' % (
            pk, rms_db(full_loop / g), 20 * np.log10(g_rms), 20 * np.log10(g_pk), 20 * np.log10(g)))
        print('[mix] loop: %.4fs (%d samples)  full-layer peak=%.3f rms=%.2f dB' % (N_LOOP / SR, N_LOOP, float(np.abs(full_loop).max()), rms_db(full_loop)))
        bar_sec = 4 * config.SEC_PER_BEAT
        for name, arr in (('base', folded[1]), ('base+p2', folded[1] + folded[2]), ('all three', full_loop)):
            secs = []
            for k in range(4):
                a = int(k * 8 * bar_sec * SR); b = int((k + 1) * 8 * bar_sec * SR)
                secs.append(round(rms_db(arr[:, a:b]), 1))
            print('[mix]   %-10s section RMS dB (bars 1-8 / 9-16 / 17-24 / 25-32): %s' % (name, secs))
        for s, name in ((1, 'base'), (2, 'phase2'), (3, 'lastspell')):
            jump = abs(float(folded[s][0, 0] - folded[s][0, -1]))
            print('[mix]   stem %-9s peak=%.3f  rms=%.2f dB  loop boundary jump=%.4f' % (name, float(np.abs(folded[s]).max()), rms_db(folded[s]), jump))
    return folded, stats


def export(folded, verbose=True):
    final_dir = config.FINAL_DIR
    out_dir = config.OUT_DIR
    final_dir.mkdir(parents=True, exist_ok=True)
    out_dir.mkdir(parents=True, exist_ok=True)
    names = {1: 'base', 2: 'phase2', 3: 'lastspell'}
    # tiny boundary smoothing: 8-sample micro-fade only at the seam is unnecessary for circular loops
    for s in (1, 2, 3):
        arr = folded[s].T.astype(np.float32)
        wav_path = final_dir / ('%s.wav' % names[s])
        sf.write(str(wav_path), arr, SR, subtype='PCM_16')
        ogg_path = out_dir / ('%s.ogg' % names[s])
        cmd = [config.FFMPEG, '-y', '-loglevel', 'error', '-i', str(wav_path), '-c:a', 'libvorbis', '-q:a', '6', '-ar', str(SR), '-ac', '2', str(ogg_path)]
        res = subprocess.run(cmd, capture_output=True, text=True)
        if res.returncode != 0 or not ogg_path.exists():
            raise RuntimeError('ffmpeg failed for %s: %s' % (names[s], res.stderr[-600:]))
        if verbose:
            print('[export] %-9s wav=%.2f MB  ogg=%.2f MB' % (names[s], wav_path.stat().st_size / 1e6, ogg_path.stat().st_size / 1e6))
    meta = {
        'title': 'Clockwork & Starlight (Final Boss Theme)',
        'bpm': config.BPM, 'bars': config.BARS, 'beatsPerBar': config.BEATS_PER_BAR,
        'sampleRate': SR, 'channels': 2, 'loopSamples': N_LOOP, 'loopSeconds': round(N_LOOP / SR, 6),
        'stems': [names[1], names[2], names[3]],
        'layers': [
            {'id': 'base', 'gain': 1.0, 'desc': 'Always on: piano toccata, strings, harpsichord, harp, celesta, synth bass, light kit'},
            {'id': 'phase2', 'gain': 1.0, 'desc': 'Phase 2 and Last Spell: choir, supersaw lead, flute, timpani, brass, synth arp, four-on-the-floor kit'},
            {'id': 'lastspell', 'gain': 1.0, 'desc': 'Last Spell: octave lead, organ, bells, string ostinato, high choir, piano tremolo, taiko & risers'},
        ],
    }
    with open(out_dir / 'meta.json', 'w') as f:
        json.dump(meta, f, indent=1)
    if verbose:
        print('[export] meta ->', out_dir / 'meta.json')


if __name__ == '__main__':
    folded, stats = mix()
    export(folded)
    with open(config.BUILD / 'mix_stats.json', 'w') as f:
        json.dump(stats, f, indent=1)