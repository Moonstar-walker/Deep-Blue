"""Render backends: FluidSynth (SF2), Surge XT (VST3 via pedalboard), sfizz (SFZ CLI) and helpers."""
import subprocess
import time
from pathlib import Path

import numpy as np
import mido
import soundfile as sf

import config


def _sec(beat):
    return beat * config.SEC_PER_BEAT


def write_midi(path, tracks, total_beat_len):
    """tracks: [{channel, program, bank_msb, bank_lsb, notes:[(beat, dur, pitch, vel)], ccs:[(beat, cc, val)]}]"""
    mid = mido.MidiFile(type=1, ticks_per_beat=960)
    tempo = mido.MidiTrack()
    tempo.append(mido.MetaMessage('set_tempo', tempo=mido.bpm2tempo(config.BPM), time=0))
    tempo.append(mido.MetaMessage('time_signature', numerator=4, denominator=4, time=0))
    tempo.append(mido.MetaMessage('end_of_track', time=int(total_beat_len * 960)))
    mid.tracks.append(tempo)
    for ti, tr in enumerate(tracks):
        t = mido.MidiTrack()
        ch = tr.get('channel', 0)
        events = []
        if 'program' in tr:
            if tr.get('bank_msb', 0):
                events.append((0, 0, mido.Message('control_change', channel=ch, control=0, value=tr['bank_msb'])))
            if tr.get('bank_lsb', 0):
                events.append((0, 0, mido.Message('control_change', channel=ch, control=32, value=tr['bank_lsb'])))
            events.append((0, 1, mido.Message('program_change', channel=ch, program=int(tr['program']))))
        for (b, dur, pitch, vel) in tr.get('notes', []):
            p = int(max(0, min(127, round(pitch))))
            v = int(max(1, min(127, round(vel))))
            events.append((b, 3, mido.Message('note_on', channel=ch, note=p, velocity=v)))
            events.append((b + max(0.02, dur), 2, mido.Message('note_off', channel=ch, note=p, velocity=0)))
        for (b, cc, val) in tr.get('ccs', []):
            events.append((b, 2, mido.Message('control_change', channel=ch, control=int(cc), value=int(max(0, min(127, round(val)))))))
        events.sort(key=lambda e: (e[0], e[1]))
        last = 0.0
        for b, _, msg in events:
            tick = int(round(b * 960))
            prev = int(round(last * 960))
            t.append(msg.copy(time=max(0, tick - prev)))
            last = b
        t.append(mido.MetaMessage('end_of_track', time=max(0, int(round(total_beat_len * 960)) - int(round(last * 960)))))
        mid.tracks.append(t)
    mid.save(str(path))


def read_audio(path, n_samples=None):
    data, sr = sf.read(str(path), always_2d=True, dtype='float32')
    if data.shape[1] == 1:
        data = np.repeat(data, 2, axis=1)
    data = data[:, :2].T.copy()
    if n_samples is not None:
        if data.shape[1] < n_samples:
            data = np.concatenate([data, np.zeros((2, n_samples - data.shape[1]), dtype=np.float32)], axis=1)
        data = data[:, :n_samples]
    return data.astype(np.float32)


class FluidSynthBackend:
    name = 'fluidsynth'

    def __init__(self):
        if not config.FLUIDSYNTH:
            raise RuntimeError('fluidsynth executable not found')

    def render(self, sf2_path, midi_path, wav_path, gain=0.9):
        wav = Path(wav_path)
        if wav.exists():
            wav.unlink()
        cmd = [config.FLUIDSYNTH, '-ni', '-q', '-F', str(wav), '-r', str(config.SR), '-g', str(gain),
               '-R', '0', '-C', '0', '-O', 'float', str(sf2_path), str(midi_path)]
        res = subprocess.run(cmd, capture_output=True, text=True, timeout=600)
        if not wav.exists():
            raise RuntimeError('fluidsynth failed: %s\n%s' % (' '.join(cmd), res.stderr[-800:]))
        return read_audio(wav)


def _to_num(s):
    return float(str(s).strip().split()[0])


class SurgeBackend:
    name = 'surge-xt'

    def __init__(self):
        if not config.SURGE_VST3:
            raise RuntimeError('Surge XT VST3 binary not found')
        from pedalboard import load_plugin
        t0 = time.time()
        print('[surge] loading %s ...' % config.SURGE_VST3, flush=True)
        self.plugin = load_plugin(config.SURGE_VST3)
        self.params = self.plugin.parameters
        print('[surge] loaded in %.1fs (%d params)' % (time.time() - t0, len(self.params)), flush=True)

    def _set_str(self, key, value):
        prm = self.params[key]
        valid = list(prm.valid_values or [])
        cand = value
        if valid and value not in valid:
            if isinstance(value, str) and value in ('True', 'False') and any(isinstance(v, bool) for v in valid):
                cand = (value == 'True')
            elif isinstance(value, bool) and any(isinstance(v, str) for v in valid):
                cand = str(value)
            else:
                raise ValueError('%s: %r not in valid values (e.g. %s)' % (key, value, valid[:6]))
        prm.value = cand

    def _set_num(self, key, value, unit=None):
        prm = self.params[key]
        raw = prm.get_raw_value_for(float(value))
        if raw is None:
            raise ValueError('%s: cannot map %r to raw' % (key, value))
        prm.raw_value = float(raw)

    def _set_nearest(self, key, value, scale=1.0):
        """Pick nearest discrete string value (times/percent/cents)."""
        prm = self.params[key]
        valid = list(prm.valid_values or [])
        target = float(value) * scale

        def keyf(v):
            s = str(v)
            num = _to_num(s)
            if 'ms' in s:
                num_ms = num
            elif ' s' in s or s.endswith('s'):
                num_ms = num * 1000.0
            else:
                num_ms = num
            return abs(num_ms - target)

        best = min(valid, key=keyf)
        prm.value = best
        return best

    def apply_patch(self, patch):
        for key, val in patch.items():
            prm = self.params[key]
            if isinstance(val, str):
                self._set_str(key, val)
            elif isinstance(val, dict):
                mode = val.get('mode', 'num')
                if mode == 'num':
                    self._set_num(key, val['value'])
                elif mode == 'ms':
                    self._set_nearest(key, val['value'])
                elif mode == 'pct':
                    self._set_nearest(key, val['value'])
                elif mode == 'cents':
                    self._set_nearest(key, val['value'])
                elif mode == 'semis':
                    self._set_nearest(key, val['value'])
                elif mode == 'raw':
                    prm.raw_value = float(val['value'])
                else:
                    raise ValueError('bad mode ' + mode)
            else:
                raise ValueError('bad patch value for %s: %r' % (key, val))

    def render(self, patch, notes, total_seconds):
        """notes: [(beat, dur_beats, pitch, vel)]"""
        self.apply_patch(patch)
        events = []
        for (b, dur, pitch, vel) in notes:
            p = int(max(0, min(127, round(pitch))))
            v = int(max(1, min(127, round(vel))))
            events.append((_sec(b), bytes([0x90, p, v])))
            events.append((_sec(b + max(0.02, dur)), bytes([0x80, p, 0])))
        events.sort(key=lambda e: e[0])
        msgs = [(m, float(t)) for t, m in events]
        audio = self.plugin(msgs, float(total_seconds), num_channels=2, sample_rate=config.SR)
        audio = np.asarray(audio, dtype=np.float32)
        if audio.ndim == 2 and audio.shape[0] == 2:
            pass
        elif audio.ndim == 2 and audio.shape[1] == 2:
            audio = audio.T
        else:
            audio = np.repeat(audio.reshape(1, -1), 2, axis=0)
        return audio


class SfizzBackend:
    """SFZ rendering through the sfizz_render CLI (used when SFZ instruments are provided)."""
    name = 'sfizz'

    def __init__(self):
        if not config.SFIZZ:
            raise RuntimeError('sfizz_render executable not found')

    def available_instruments(self):
        if not config.SFZ_DIR.exists():
            return {}
        return {p.stem: p for p in config.SFZ_DIR.glob('*.sfz')}

    def render(self, sfz_path, midi_path, wav_path, gain=0.9):
        wav = Path(wav_path)
        if wav.exists():
            wav.unlink()
        cmd = [config.SFIZZ, '--sfz', str(sfz_path), '--midi', str(midi_path), '--wav', str(wav), '-s', str(config.SR), '-q', '3', '--use-eot']
        res = subprocess.run(cmd, capture_output=True, text=True, timeout=600)
        if not wav.exists():
            raise RuntimeError('sfizz_render failed: %s\n%s%s' % (' '.join(cmd), res.stdout[-400:], res.stderr[-400:]))
        audio = read_audio(wav)
        # sfizz_render has no gain flag; trim leading silence and normalise peak for parity with other backends
        mono = np.abs(audio).max(axis=0)
        idx = np.argmax(mono > 1e-4)
        audio = audio[:, idx:]
        peak = float(np.abs(audio).max())
        if peak > 1e-6:
            audio = audio / peak * 0.8 * gain
        return audio.astype(np.float32)