"""Render every part of the song to 48 kHz stereo float WAV files (with caching)."""
import argparse
import json
import os
import time
from pathlib import Path

import soundfile as sf

import backends
import compose
import config
import synth_dsp


def render_all(force=False, only=None, keep_wav=True):
    config.ensure_dirs()
    song = compose.build()
    wav_dir = config.WAV_DIR
    n = config.N_RENDER
    total_sec = n / config.SR

    fs = None
    surge = None
    sfizz = None
    manifest = {}
    for part in song['parts']:
        pid = part['id']
        if only and pid not in only:
            continue
        out = wav_dir / ('%s.wav' % pid)
        manifest[pid] = {'stem': part['stem'], 'kind': part['kind'], 'wav': str(out)}
        if out.exists() and not force:
            print('[render] %-18s cached' % pid, flush=True)
            continue
        t0 = time.time()
        if part['kind'] == 'sf2':
            sf2_path = config.SF2[part['sf2']]
            if not Path(sf2_path).exists():
                raise RuntimeError('missing soundfont %s' % sf2_path)
            midi_path = config.MIDI_DIR / ('%s.mid' % pid)
            backends.write_midi(midi_path, part['tracks'], config.TOTAL_BEATS + 0.25)
            fs = fs or backends.FluidSynthBackend()
            gain = part.get('gain', 0.8)
            audio = fs.render(sf2_path, midi_path, out, gain=gain)
        elif part['kind'] == 'surge':
            import patches
            surge = surge or backends.SurgeBackend()
            audio = surge.render(patches.all_patches()[part['patch']], part['notes'], total_sec)
            audio = _fit(audio, n)
            sf.write(str(out), audio.T, config.SR, subtype='FLOAT')
        elif part['kind'] == 'sfz':
            sfizz = sfizz or backends.SfizzBackend()
            inst = sfizz.available_instruments().get(part['sf2'])
            if inst is None:
                print('[render] %-18s sfz instrument %r not found -> skipped' % (pid, part['sf2']), flush=True)
                continue
            midi_path = config.MIDI_DIR / ('%s.mid' % pid)
            backends.write_midi(midi_path, part['tracks'], config.TOTAL_BEATS + 0.25)
            audio = sfizz.render(inst, midi_path, out, gain=part.get('gain', 0.8))
        else:
            raise ValueError(part['kind'])
        audio = _fit(audio, n)
        sf.write(str(out), audio.T, config.SR, subtype='FLOAT')
        print('[render] %-18s stem=%d %-5s %.1fs peak=%.3f' % (pid, part['stem'], part['kind'], time.time() - t0, float(abs(audio).max())), flush=True)

    # DSP drum kits & cinematic FX
    for name, fn in (('base_kit', synth_dsp.base_kit), ('phase2_kit', synth_dsp.phase2_kit), ('last_kit', synth_dsp.last_kit)):
        out = wav_dir / ('%s.wav' % name)
        manifest[name] = {'stem': {'base_kit': 1, 'phase2_kit': 2, 'last_kit': 3}[name], 'kind': 'dsp', 'wav': str(out)}
        if out.exists() and not force:
            print('[render] %-18s cached' % name, flush=True)
            continue
        t0 = time.time()
        buf, kicks = fn()
        buf = _fit(buf.astype('float32'), n)
        sf.write(str(out), buf.T, config.SR, subtype='FLOAT')
        print('[render] %-18s dsp   %.1fs peak=%.3f' % (name, time.time() - t0, float(abs(buf).max())), flush=True)

    # kick schedules for sidechain ducking
    k1, k2, k3 = synth_dsp.kick_times()
    with open(config.BUILD / 'kicks.json', 'w') as f:
        json.dump({'base_kit': k1, 'phase2_kit': k2, 'last_kit': k3}, f)
    with open(config.BUILD / 'manifest.json', 'w') as f:
        json.dump(manifest, f, indent=1)
    return manifest


def _fit(audio, n):
    import numpy as np
    if audio.shape[1] < n:
        audio = np.concatenate([audio, np.zeros((2, n - audio.shape[1]), dtype=audio.dtype)], axis=1)
    return audio[:, :n].astype('float32')


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--force', action='store_true')
    ap.add_argument('--only', default='')
    args = ap.parse_args()
    only = [s for s in args.only.split(',') if s] or None
    config.report()
    render_all(force=args.force, only=only)