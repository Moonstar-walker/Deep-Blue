"""Composition for 'Clockwork & Starlight' — 32-bar D minor final-boss theme (172 BPM, 4/4).

Stems: 1 = base (always playing), 2 = phase2 (second phase & last spell), 3 = lastspell (desperation phase).
"""
import random

import config

BAR_CHORDS = (
    'Dm', 'Bb', 'F', 'C', 'Dm', 'Bb', 'Gm', 'A',
    'Bb', 'C', 'Am', 'Dm', 'Gm', 'Bb', 'C', 'A',
    'Dm', 'Dm', 'Bb', 'Bb', 'Gm', 'A', 'Dm', 'A',
    'F', 'C', 'Dm', 'Bb', 'Gm', 'A', 'Dm', 'A',
)
PC = {'C': 0, 'C#': 1, 'D': 2, 'D#': 3, 'E': 4, 'F': 5, 'F#': 6, 'G': 7, 'G#': 8, 'A': 9, 'Bb': 10, 'B': 11}
VOICING = {
    'Dm': (62, 65, 69), 'Bb': (62, 65, 70), 'F': (60, 65, 69), 'C': (60, 64, 67),
    'Am': (60, 64, 69), 'Gm': (62, 67, 70), 'A': (61, 64, 69),
}
BASS = {'Dm': 38, 'Bb': 34, 'F': 41, 'C': 36, 'Am': 33, 'Gm': 31, 'A': 33}
TIMPA = {'Dm': 38, 'Bb': 46, 'F': 41, 'C': 36, 'Am': 45, 'Gm': 43, 'A': 45}
D_MINOR_HARM = (2, 4, 5, 7, 9, 10, 1)


def P(name):
    if len(name) == 2:
        return 12 * (int(name[1]) + 1) + PC[name[0]]
    return 12 * (int(name[2]) + 1) + PC[name[:2]]


def B(bar, beat=0.0):
    return (bar - 1) * 4.0 + beat


def section(bar):
    return 'A' if bar <= 8 else 'B' if bar <= 16 else 'C' if bar <= 24 else 'D'


def dyn(bar, a, b, c, d):
    return {'A': a, 'B': b, 'C': c, 'D': d}[section(bar)]


def scale_notes():
    return [m for m in range(24, 110) if m % 12 in D_MINOR_HARM]


_SCALE = scale_notes()


def scale_run(start_midi, count, up=True):
    if up:
        i = _SCALE.index(start_midi) if start_midi in _SCALE else min(range(len(_SCALE)), key=lambda k: abs(_SCALE[k] - start_midi))
        return _SCALE[i:i + count]
    i = _SCALE.index(start_midi) if start_midi in _SCALE else min(range(len(_SCALE)), key=lambda k: abs(_SCALE[k] - start_midi))
    lo = max(0, i - count + 1)
    return list(reversed(_SCALE[lo:i + 1]))


MELODY = {
    1: [('A5', .5), ('D6', .5), ('C#6', .5), ('D6', .5), ('F6', 1), ('E6', .5), ('D6', .5)],
    2: [('D6', .5), ('Bb5', .5), ('D6', .5), ('F6', .5), ('E6', 1), ('D6', .5), ('C6', .5)],
    3: [('A5', .5), ('C6', .5), ('F6', .5), ('E6', .5), ('F6', .5), ('G6', .5), ('A6', .5), ('G6', .5)],
    4: [('E6', .75), ('D6', .25), ('C6', .5), ('G5', .5), ('E5', .5), ('G5', .5), ('C6', .5), ('E6', .5)],
    5: [('D6', .5), ('A5', .5), ('D6', .5), ('F6', .5), ('A6', .5), ('G6', .25), ('F6', .25), ('E6', .5), ('D6', .5)],
    6: [('F6', .5), ('E6', .5), ('D6', .5), ('Bb5', .5), ('D6', .5), ('F6', .5), ('G6', .5), ('F6', .5)],
    7: [('G6', .5), ('F6', .5), ('D6', .5), ('Bb5', .5), ('A5', .5), ('Bb5', .5), ('C6', .5), ('D6', .5)],
    8: [('E6', .5), ('C#6', .5), ('A5', .5), ('C#6', .5), ('E6', .5), ('G6', .5), ('A6', .5), ('E6', .5)],
    9: [('F6', .5), ('D6', .5), ('F6', .5), ('G6', .5), ('F6', .75), ('D6', .25), ('C6', .5), ('Bb5', .5)],
    10: [('C6', .5), ('E6', .5), ('G6', .5), ('E6', .5), ('G6', .5), ('A6', .5), ('G6', .5), ('E6', .5)],
    11: [('A6', .5), ('G6', .5), ('E6', .5), ('C6', .5), ('E6', .5), ('A5', .5), ('C6', .5), ('E6', .5)],
    12: [('D6', .5), ('F6', .5), ('A6', .5), ('F6', .5), ('D6', .5), ('A5', .5), ('D6', 1.0)],
    13: [('Bb5', .5), ('D6', .5), ('G6', .5), ('F6', .5), ('D6', .5), ('Bb5', .5), ('C6', .5), ('D6', .5)],
    14: [('F6', .5), ('D6', .5), ('Bb5', .5), ('D6', .5), ('F6', .5), ('G6', .5), ('A6', .5), ('Bb6', .5)],
    15: [('A6', .5), ('G6', .5), ('E6', .5), ('G6', .5), ('A6', .5), ('Bb6', .5), ('A6', .5), ('G6', .5)],
    16: [('E6', 1.0), ('C#6', .5), ('E6', .5), ('A5', .5), ('C#6', .5), ('E6', .5), ('A6', .5)],
    17: [('D6', .5), ('D6', .25), ('E6', .25), ('F6', .5), ('A6', .5), ('G6', .5), ('F6', .5), ('E6', .5), ('F6', .5)],
    18: [('A6', .75), ('G6', .25), ('F6', .5), ('D6', .5), ('E6', .5), ('F6', .5), ('G6', .5), ('A6', .5)],
    19: [('Bb6', .75), ('A6', .25), ('F6', .5), ('D6', .5), ('F6', .5), ('G6', .5), ('A6', .5), ('Bb6', .5)],
    20: [('A6', .5), ('G6', .5), ('F6', .5), ('D6', .5), ('C6', .5), ('D6', .5), ('F6', .5), ('Bb6', .5)],
    21: [('G6', .5), ('Bb6', .5), ('A6', .5), ('G6', .5), ('F6', .5), ('D6', .5), ('F6', .5), ('G6', .5)],
    22: [('A6', .75), ('E6', .25), ('C#6', .5), ('E6', .5), ('A6', .5), ('G6', .5), ('E6', .5), ('C#6', .5)],
    23: [('D6', .5), ('F6', .5), ('A6', .5), ('D7', .75), ('C7', .25), ('A6', .5), ('G6', .5), ('F6', .5)],
    24: [('E6', .5), ('C#6', .5), ('E6', .5), ('G6', .5), ('A6', .5), ('G6', .25), ('F6', .25), ('E6', .5), ('C#6', .5)],
    25: [('A5', .5), ('C6', .5), ('F6', .5), ('E6', .5), ('F6', .5), ('G6', .5), ('A6', .5), ('G6', .5)],
    26: [('E6', .5), ('G6', .5), ('E6', .5), ('C6', .5), ('D6', .5), ('E6', .5), ('G6', .5), ('A6', .5)],
    27: [('F6', .75), ('E6', .25), ('D6', .5), ('A5', .5), ('D6', .5), ('F6', .5), ('A6', .5), ('G6', .5)],
    28: [('F6', .5), ('D6', .5), ('Bb5', .5), ('D6', .5), ('F6', .5), ('G6', .5), ('F6', .5), ('D6', .5)],
    29: [('G6', .5), ('D6', .5), ('Bb5', .5), ('D6', .5), ('G6', .5), ('A6', .5), ('Bb6', .5), ('A6', .5)],
    30: [('A6', .5), ('E6', .5), ('C#6', .5), ('E6', .5), ('G6', .5), ('F6', .5), ('E6', .5), ('C#6', .5)],
    31: [('D6', .5), ('F6', .5), ('A6', .5), ('F6', .5), ('D6', .5), ('A5', .5), ('D6', .5), ('F6', .5)],
    32: [('E6', .5), ('E6', .5), ('C#6', .5), ('C#6', .5), ('A5', .5), ('A5', .5), ('G5', .5), ('E5', .5)],
}
TRANSITION_BARS = (8, 16, 24, 32)


def melody_notes(transpose=0, vel_scale=1.0):
    notes = []
    for bar in range(1, config.BARS + 1):
        t = 0.0
        base_vel = dyn(bar, 96, 100, 106, 102)
        for name, dur in MELODY[bar]:
            acc = 4 if abs(t - round(t)) < 1e-6 else -4
            vel = (base_vel + acc) * vel_scale
            notes.append((B(bar, t), dur * 0.92, P(name) + transpose, vel))
            t += dur
        assert abs(t - 4.0) < 1e-6, (bar, t)
    return notes


def _sf2(pid, stem, sf2key, tracks):
    return {'id': pid, 'stem': stem, 'kind': 'sf2', 'sf2': sf2key, 'tracks': tracks}


def _surge(pid, stem, patch, notes):
    return {'id': pid, 'stem': stem, 'kind': 'surge', 'patch': patch, 'notes': notes}


def piano_rh():
    rnd = random.Random(101)
    pats = [
        [0, 1, 2, 3, 2, 1, 0, 1, 2, 3, 4, 3, 2, 1, 2, 3],
        [0, 2, 1, 3, 2, 4, 3, 2, 1, 3, 2, 4, 3, 2, 1, 0],
        [3, 2, 1, 0, 1, 2, 3, 4, 3, 2, 1, 2, 3, 4, 5, 4],
        [0, 3, 2, 4, 1, 3, 2, 5, 4, 3, 2, 1, 0, 2, 3, 4],
        [5, 4, 3, 2, 3, 1, 2, 0, 1, 2, 3, 1, 2, 4, 3, 2],
        [0, 1, 3, 2, 4, 3, 5, 4, 3, 2, 1, 2, 0, 1, 2, 3],
    ]
    notes = []
    for bar in range(1, config.BARS + 1):
        ch = BAR_CHORDS[bar - 1]
        v = VOICING[ch]
        tones = [v[0], v[1], v[2], v[0] + 12, v[1] + 12, v[2] + 12]
        base = dyn(bar, 86, 90, 98, 94)
        pat = pats[(bar - 1) % len(pats)]
        steps = 16
        if bar in TRANSITION_BARS:
            steps = 8
            start = 86 if bar == 32 else (69 if bar == 24 else (77 if bar == 16 else 74))
            run = scale_run(start, 8, up=(bar != 32))
            for i in range(8):
                vel = 82 + i * 3.5 + rnd.randint(-2, 2)
                notes.append((B(bar, 2.0 + i * 0.25), 0.22, run[i], vel))
        for i in range(steps):
            t = i * 0.25
            pitch = tones[pat[i]]
            if i % 4 == 0:
                vel = base + 16
            elif i % 2 == 0:
                vel = base + 4
            else:
                vel = base - 8
            vel += rnd.randint(-3, 3)
            notes.append((B(bar, t), 0.22, pitch, vel))
    return notes


def piano_lh():
    notes = []
    for bar in range(1, config.BARS + 1):
        ch = BAR_CHORDS[bar - 1]
        v = VOICING[ch]
        r = BASS[ch]
        base = dyn(bar, 84, 88, 94, 90)
        notes += [(B(bar, 0.0), 0.9, r, base + 6), (B(bar, 0.0), 0.9, r + 12, base),
                  (B(bar, 0.5), 0.4, v[0], base - 12), (B(bar, 1.0), 0.4, v[1], base - 8),
                  (B(bar, 1.5), 0.4, v[2], base - 12),
                  (B(bar, 2.0), 0.9, r + 12, base + 2), (B(bar, 2.0), 0.9, r + 19, base - 8),
                  (B(bar, 2.5), 0.4, v[2], base - 12), (B(bar, 3.0), 0.4, v[1], base - 8),
                  (B(bar, 3.5), 0.4, v[0], base - 12)]
    return notes


def harpsichord():
    notes = []
    for bar in range(1, config.BARS + 1):
        v = VOICING[BAR_CHORDS[bar - 1]]
        order = [v[2] + 12, v[0] + 12, v[1] + 12, v[2] + 12, v[1] + 12, v[0] + 12, v[1] + 12, v[2] + 12]
        base = dyn(bar, 68, 72, 82, 76)
        for i, pitch in enumerate(order):
            vel = base + (8 if i % 4 == 2 else 0) + (2 if i % 2 == 0 else -4)
            notes.append((B(bar, i * 0.5), 0.42, pitch, vel))
        if bar in TRANSITION_BARS:
            run = scale_run(v[2] + 12, 8, up=(bar != 32))
            for i, pitch in enumerate(run):
                notes.append((B(bar, 2.0 + i * 0.25), 0.2, pitch, 76 + i * 2))
    return notes


def strings_mid():
    notes, ccs = [], []
    for bar in range(1, config.BARS + 1):
        v = VOICING[BAR_CHORDS[bar - 1]]
        base = dyn(bar, 78, 82, 92, 86)
        for p in v:
            notes.append((B(bar, 0.0), 4.12, p + 12, base))
            notes.append((B(bar, 0.0), 4.12, p, base - 4))
        peak = 116 if bar in TRANSITION_BARS else dyn(bar, 96, 102, 116, 108)
        ccs += [(B(bar, 0.0) + 0.01, 11, base + 4), (B(bar, 1.5), 11, peak), (B(bar, 3.6), 11, base - 2)]
    return notes, ccs


def strings_high():
    notes, ccs = [], []
    for bar in range(1, config.BARS + 1):
        v = VOICING[BAR_CHORDS[bar - 1]]
        base = dyn(bar, 70, 74, 84, 78)
        notes.append((B(bar, 0.0), 4.12, v[2] + 24, base))
        notes.append((B(bar, 0.0), 4.12, v[1] + 24, base - 4))
        peak = 112 if bar in TRANSITION_BARS else dyn(bar, 92, 98, 112, 104)
        ccs += [(B(bar, 0.0) + 0.01, 11, base), (B(bar, 2.0), 11, peak), (B(bar, 3.7), 11, base - 6)]
    return notes, ccs


def harp():
    notes = []
    for bar in range(1, config.BARS + 1):
        v = VOICING[BAR_CHORDS[bar - 1]]
        if bar in (1, 17, 25):
            seq = [v[0] + 12, v[1] + 12, v[2] + 12, v[0] + 24, v[1] + 24, v[2] + 24]
            for i, p in enumerate(seq):
                notes.append((B(bar, i * 0.09), 0.9, p, 82 + i * 3))
        if bar in TRANSITION_BARS:
            run = scale_run(62, 12, up=True)
            for i, p in enumerate(run):
                notes.append((B(bar, 2.0 + i * 0.165), 0.5, p, 76 + i * 2.2))
        if 9 <= bar <= 16:
            seq = [v[0] + 12, v[1] + 12, v[2] + 12, v[0] + 24]
            for i, p in enumerate(seq):
                notes.append((B(bar, 2.0 + i * 0.125), 0.6, p, 74 + i * 3))
    return notes


def celesta():
    notes = []
    for bar in range(1, config.BARS + 1):
        v = VOICING[BAR_CHORDS[bar - 1]]
        tones = [v[0] + 24, v[1] + 24, v[2] + 24, v[0] + 36]
        pat = [0, 1, 2, 3, 2, 1]
        beats = [0.5, 1.0, 1.5, 2.5, 3.0, 3.5]
        for i, bt in enumerate(beats):
            pitch = tones[pat[(i + bar) % 6]]
            notes.append((B(bar, bt), 0.55, pitch, 64 + (6 if i % 3 == 0 else 0)))
        if section(bar) == 'C':
            notes.append((B(bar, 3.75), 0.4, tones[2] + 12, 60))
    return notes


def synth_bass():
    notes = []
    for bar in range(1, config.BARS + 1):
        r = BASS[BAR_CHORDS[bar - 1]]
        if r < 36:
            r += 12
        pat_a = [0, 0, 0, 0, 0, 12, 0, 0, 12, 0, 0, 12, 0, 0, 12, 0]
        pat_b = [0, 0, 12, 0, 0, 0, 12, 0, 0, 12, 0, 0, 0, 12, 0, 12]
        pat = pat_a if bar % 2 else pat_b
        for i, off in enumerate(pat):
            vel = 98 if i % 4 == 0 else (86 if i % 2 == 0 else 78)
            notes.append((B(bar, i * 0.25), 0.21, r + off, vel))
    return notes


def choir():
    notes, ccs = [], []
    for bar in range(1, config.BARS + 1):
        v = VOICING[BAR_CHORDS[bar - 1]]
        base = dyn(bar, 86, 88, 98, 92)
        for p in v:
            notes.append((B(bar, 0.0), 4.14, p + 12, base))
        ccs += [(B(bar, 0.0) + 0.01, 11, base - 14), (B(bar, 2.0), 11, base + 14), (B(bar, 3.75), 11, base - 6)]
    return notes, ccs


def flute():
    notes = []
    for bar in (4, 8, 12, 16, 20, 24, 28, 32):
        v = VOICING[BAR_CHORDS[bar - 1]]
        run = scale_run(v[0] + 24, 8, up=True)
        for i, p in enumerate(run):
            notes.append((B(bar, 2.0 + i * 0.25), 0.22, p + 12 if p < 84 else p, 88 + i * 1.8))
    for bar in (2, 6, 10, 14, 18, 22, 26, 30):
        v = VOICING[BAR_CHORDS[bar - 1]]
        notes.append((B(bar, 3.0), 0.9, v[2] + 24, 82))
        notes.append((B(bar, 3.5), 0.45, v[1] + 24, 80))
    return notes


def timpani():
    notes = []
    for bar in range(1, config.BARS + 1):
        t = TIMPA[BAR_CHORDS[bar - 1]]
        base = dyn(bar, 92, 96, 104, 100)
        notes.append((B(bar, 0.0), 1.2, t, base))
        notes.append((B(bar, 2.0), 0.8, t, base - 14))
        if section(bar) in ('C', 'D'):
            notes.append((B(bar, 2.5), 0.4, t, base - 20))
            notes.append((B(bar, 3.5), 0.4, t, base - 16))
        if bar in TRANSITION_BARS:
            for i in range(8):
                notes.append((B(bar, 3.0 + i * 0.125), 0.16, t, 70 + i * 4.5))
    return notes


def brass():
    notes = []
    for bar in range(1, config.BARS + 1):
        ch = BAR_CHORDS[bar - 1]
        r = BASS[ch]
        if r < 36:
            r += 12
        base = dyn(bar, 82, 88, 100, 94)
        hits = [(0.0, 1.3, base)]
        if section(bar) in ('C', 'D'):
            hits += [(2.0, 0.42, base - 8), (3.0, 0.42, base - 2), (3.5, 0.4, base - 10)]
        elif bar >= 13:
            hits += [(3.0, 0.5, base - 8)]
        for (bt, dur, vel) in hits:
            for p in (r + 12, r + 19, r + 24):
                notes.append((B(bar, bt), dur, p, vel))
    return notes


def synth_arp(patch='arp_soft'):
    notes = []
    for bar in range(1, config.BARS + 1):
        v = VOICING[BAR_CHORDS[bar - 1]]
        tones = [v[0] + 12, v[1] + 12, v[2] + 12, v[0] + 24, v[2] + 12, v[1] + 12]
        base = dyn(bar, 86, 90, 98, 94)
        rot = bar % 3
        for i in range(16):
            k = (i + rot) % 6
            vel = base + (10 if i % 4 == 0 else (-8 if i % 2 else 0))
            notes.append((B(bar, i * 0.25), 0.22, tones[k], vel))
    return notes


def synth_arp_bright():
    notes = []
    for bar in range(1, config.BARS + 1):
        v = VOICING[BAR_CHORDS[bar - 1]]
        tones = [v[0] + 24, v[1] + 24, v[2] + 24, v[0] + 36, v[2] + 36, v[0] + 36, v[2] + 24, v[1] + 24]
        base = dyn(bar, 84, 88, 96, 92)
        for i in range(16):
            k = (i + bar * 2) % 8
            vel = base + (12 if i % 4 == 0 else (-8 if i % 2 else 0))
            notes.append((B(bar, i * 0.25), 0.21, tones[k], vel))
    return notes


def organ():
    notes, ccs = [], []
    for bar in range(1, config.BARS + 1):
        ch = BAR_CHORDS[bar - 1]
        v = VOICING[ch]
        r = BASS[ch]
        if r < 36:
            r += 12
        base = dyn(bar, 80, 84, 92, 88)
        for p in (r + 12, r + 19, r + 24, v[1] + 12, v[2] + 12):
            notes.append((B(bar, 0.0), 4.05, p, base))
        ccs += [(B(bar, 0.0) + 0.01, 11, base - 4), (B(bar, 2.0), 11, base + 10), (B(bar, 3.8), 11, base - 4)]
    return notes, ccs


def bell_run():
    notes = []
    for bar in range(1, config.BARS + 1):
        v = VOICING[BAR_CHORDS[bar - 1]]
        tones = [v[0] + 24, v[1] + 24, v[2] + 24, v[0] + 36, v[2] + 36, v[0] + 36, v[2] + 36, v[0] + 36]
        for i in range(16):
            pitch = tones[(i + bar) % 8]
            vel = 70 + (8 if i % 4 == 0 else 0) - (4 if i % 2 else 0)
            notes.append((B(bar, i * 0.25), 0.3, pitch, vel))
    return notes


def strings_ostinato():
    notes = []
    for bar in range(1, config.BARS + 1):
        v = VOICING[BAR_CHORDS[bar - 1]]
        tone = v[2] + 12
        alt = v[0] + 24
        base = dyn(bar, 76, 82, 92, 88)
        for i in range(16):
            pitch = alt if i % 8 == 6 else tone
            vel = base + (12 if i % 4 == 0 else -10)
            notes.append((B(bar, i * 0.25), 0.24, pitch, vel))
    return notes


def choir_high():
    notes, ccs = [], []
    for bar in range(1, config.BARS + 1):
        v = VOICING[BAR_CHORDS[bar - 1]]
        base = dyn(bar, 74, 78, 88, 82)
        for p in (v[1] + 12, v[2] + 12):
            notes.append((B(bar, 0.0), 4.14, p, base))
        ccs += [(B(bar, 0.0) + 0.01, 11, base - 10), (B(bar, 1.5), 11, base + 16), (B(bar, 3.7), 11, base - 6)]
    return notes, ccs


def piano_trem():
    notes = []
    for bar in list(range(17, 25)) + list(range(29, 33)):
        ch = BAR_CHORDS[bar - 1]
        v = VOICING[ch]
        r = BASS[ch]
        if r < 36:
            r += 12
        hi = r + 36 if (r + 36) <= 96 else r + 24
        lo = hi - 12
        base = 84 if bar <= 24 else 78
        for i in range(16):
            pitch = lo if i % 2 == 0 else hi
            vel = base + (10 if i % 4 == 0 else -6)
            notes.append((B(bar, i * 0.25), 0.22, pitch, vel))
    return notes


def build():
    parts = []
    rh = piano_rh(); lh = piano_lh()
    parts.append(_sf2('piano_rh', 1, 'piano', [{'channel': 0, 'program': 1, 'notes': rh}]))
    parts.append(_sf2('piano_lh', 1, 'piano', [{'channel': 0, 'program': 0, 'notes': lh}]))
    parts.append(_sf2('harpsichord', 1, 'orchestra', [{'channel': 0, 'program': 9, 'notes': harpsichord()}]))
    sm, sm_cc = strings_mid()
    parts.append(_sf2('strings_mid', 1, 'orchestra', [{'channel': 0, 'program': 1, 'notes': sm, 'ccs': sm_cc}]))
    sh, sh_cc = strings_high()
    parts.append(_sf2('strings_high', 1, 'orchestra', [{'channel': 0, 'program': 10, 'notes': sh, 'ccs': sh_cc}]))
    parts.append(_sf2('harp', 1, 'orchestra', [{'channel': 0, 'program': 8, 'notes': harp()}]))
    parts.append(_sf2('celesta', 1, 'gm', [{'channel': 0, 'program': 8, 'notes': celesta()}]))
    parts.append(_surge('bass_synth', 1, 'bass', synth_bass()))

    ch, ch_cc = choir()
    parts.append(_sf2('choir', 2, 'choir', [{'channel': 0, 'program': 3, 'notes': ch, 'ccs': ch_cc}]))
    parts.append(_surge('lead', 2, 'lead_supersaw', melody_notes(0, 1.0)))
    parts.append(_sf2('flute', 2, 'flute', [{'channel': 0, 'program': 0, 'notes': flute()}]))
    parts.append(_sf2('timpani', 2, 'timpani', [{'channel': 0, 'program': 47, 'notes': timpani()}]))
    parts.append(_sf2('brass', 2, 'orchestra', [{'channel': 0, 'program': 26, 'notes': brass()}]))
    parts.append(_surge('arp_soft', 2, 'arp_soft', synth_arp()))

    parts.append(_surge('lead2', 3, 'lead_bright', melody_notes(12, 0.86)))
    org, org_cc = organ()
    parts.append(_sf2('organ', 3, 'gm', [{'channel': 0, 'program': 19, 'notes': org, 'ccs': org_cc}]))
    parts.append(_sf2('bell_run', 3, 'gm', [{'channel': 0, 'program': 9, 'notes': bell_run()}]))
    parts.append(_sf2('strings_ostinato', 3, 'orchestra', [{'channel': 0, 'program': 11, 'notes': strings_ostinato()}]))
    chh, chh_cc = choir_high()
    parts.append(_sf2('choir_high', 3, 'choir', [{'channel': 0, 'program': 1, 'notes': chh, 'ccs': chh_cc}]))
    parts.append(_sf2('piano_trem', 3, 'piano', [{'channel': 0, 'program': 1, 'notes': piano_trem()}]))
    parts.append(_surge('arp_bright', 3, 'arp_bright', synth_arp_bright()))
    return {'parts': parts, 'bars': BAR_CHORDS, 'bpm': config.BPM, 'transition_bars': TRANSITION_BARS}


if __name__ == '__main__':
    song = build()
    for p in song['parts']:
        n = len(p.get('notes', [])) or sum(len(t['notes']) for t in p['tracks'])
        print('%-18s stem=%d kind=%-5s notes=%d' % (p['id'], p['stem'], p['kind'], n))