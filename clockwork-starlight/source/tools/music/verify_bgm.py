"""Verification of exported BGM stems (format, loop seam, layer dynamics)."""
import json
import subprocess
import sys

import numpy as np
import soundfile as sf

import config


def rms_db(x):
    return 20.0 * np.log10(np.sqrt(np.mean(np.asarray(x, dtype=np.float64) ** 2)) + 1e-12)


def main():
    names = ('base', 'phase2', 'lastspell')
    ok = True
    report = {'stems': {}, 'checks': {}}
    decoded = {}
    for name in names:
        wav = config.OUT_DIR / (name + '.wav')
        ogg = config.OUT_DIR / (name + '.ogg')
        if not wav.exists():
            wav = config.FINAL_DIR / (name + '.wav')
        w_ok = wav.exists() and ogg.exists()
        if not w_ok:
            print('[verify] MISSING', name, wav, ogg)
            ok = False
            continue
        w, sr = sf.read(str(wav), always_2d=True, dtype='float32')
        o, osr = sf.read(str(ogg), always_2d=True, dtype='float32')
        info = {'wav_samples': int(len(w)), 'ogg_samples': int(len(o)), 'wav_sr': int(sr), 'ogg_sr': int(osr),
                'wav_peak': round(float(np.abs(w).max()), 4), 'ogg_peak': round(float(np.abs(o).max()), 4),
                'wav_rms_db': round(rms_db(w), 2), 'ogg_rms_db': round(rms_db(o), 2),
                'size_ogg_kb': round(ogg.stat().st_size / 1024.0, 1),
                'seam_jump': round(float(np.abs(o[0] - o[-1]).max()), 4)}
        report['stems'][name] = info
        checks = {
            'wav_len_eq_loop': len(w) == config.N_LOOP,
            'ogg_len_within_64': abs(len(o) - config.N_LOOP) <= 64,
            'sr_44100': sr == 44100 and osr == 44100,
            'stereo': w.shape[1] == 2 and o.shape[1] == 2,
            'no_clipping': info['wav_peak'] < 0.999 and info['ogg_peak'] < 0.999,
            'not_silent': info['wav_rms_db'] > -34.0,
            'seam_continuous': info['seam_jump'] < 0.08,
            'ogg_matches_wav_rms': abs(info['wav_rms_db'] - info['ogg_rms_db']) < 0.8,
        }
        for k, v in checks.items():
            report['checks']['%s.%s' % (name, k)] = bool(v)
            if not v:
                ok = False
                print('[verify] FAIL %s.%s -> %s' % (name, k, info))
        decoded[name] = o
    if len(decoded) == 3:
        full = decoded['base'] + decoded['phase2'] + decoded['lastspell']
        p2 = decoded['base'] + decoded['phase2']
        b = decoded['base']
        rep = {
            'layer_rms_db': {'base': round(rms_db(b), 2), 'base+phase2': round(rms_db(p2), 2), 'all': round(rms_db(full), 2)},
            'lift_phase2_db': round(rms_db(p2) - rms_db(b), 2),
            'lift_lastspell_db': round(rms_db(full) - rms_db(p2), 2),
            'layered_peak': round(float(np.abs(full).max()), 4),
            'layered_ogg_peak': round(float(np.abs(full).max()), 4),
        }
        report['mix'] = rep
        checks = {
            'phase2_adds_energy': rep['lift_phase2_db'] > 1.5,
            'lastspell_adds_energy': rep['lift_lastspell_db'] > 1.0,
            'layered_no_clip': rep['layered_peak'] < 0.995,
        }
        for k, v in checks.items():
            report['checks'][k] = bool(v)
            if not v:
                ok = False
        print('[verify] layer RMS:', rep['layer_rms_db'], 'lifts: +%.2f dB / +%.2f dB  layered peak %.3f' % (
            rep['lift_phase2_db'], rep['lift_lastspell_db'], rep['layered_peak']))
    meta = config.OUT_DIR / 'meta.json'
    if meta.exists():
        report['meta'] = json.loads(meta.read_text())
    report['ok'] = ok
    with open(config.BUILD / 'verify_report.json', 'w') as f:
        json.dump(report, f, indent=1)
    print('[verify]', 'ALL CHECKS PASSED' if ok else 'SOME CHECKS FAILED', '(%d checks)' % len(report['checks']))
    if '-v' in sys.argv:
        print(json.dumps(report, indent=1))
    return ok


if __name__ == '__main__':
    sys.exit(0 if main() else 1)