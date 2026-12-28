"""Configuration & tool discovery for the Clockwork & Starlight BGM pipeline."""
import os
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
TOOLS = ROOT / 'tools'
BUILD = TOOLS / 'music' / 'build'
MIDI_DIR = BUILD / 'midi'
WAV_DIR = BUILD / 'wav'
FINAL_DIR = BUILD / 'final'
OUT_DIR = ROOT / 'assets' / 'bgm'

SR = 44100
BPM = 172.0
BEATS_PER_BAR = 4
BARS = 32
TOTAL_BEATS = BARS * BEATS_PER_BAR
LOOP_SEC = TOTAL_BEATS * 60.0 / BPM
N_LOOP = int(round(LOOP_SEC * SR))
TAIL_SEC = 4.0
N_TAIL = int(TAIL_SEC * SR)
N_RENDER = N_LOOP + N_TAIL
SEC_PER_BEAT = 60.0 / BPM

STEMS = ('base', 'phase2', 'lastspell')


def _first_existing(paths):
    for p in paths:
        if p and Path(p).exists():
            return str(p)
    return None


def _find_glob(base, pattern):
    hits = sorted(Path(base).glob(pattern))
    return str(hits[0]) if hits else None


SF2_DIR = Path(os.environ.get('CS_SF2_DIR', str(ROOT.parent / 'soundbanks' / 'sf2')))
SF2 = {
    'piano': SF2_DIR / 'Nice-Steinway-v3.8.sf2',
    'orchestra': SF2_DIR / 'Nice-Strings-PlusOrchestra-v1.6.sf2',
    'choir': SF2_DIR / 'KBH-Real-Choir-V2.5.sf2',
    'flute': SF2_DIR / 'Expressive Flute SSO-v1.2.sf2',
    'timpani': SF2_DIR / 'Timpani v2.0.sf2',
    'gm': SF2_DIR / 'GeneralUser_GS_v1_471.sf2',
}

FLUIDSYNTH = _first_existing([
    os.environ.get('CS_FLUIDSYNTH'),
    shutil.which('fluidsynth'),
    _find_glob(TOOLS / 'bin' / 'fluidsynth', '**/bin/fluidsynth.exe'),
    '/usr/bin/fluidsynth',
])

FFMPEG = _first_existing([os.environ.get('CS_FFMPEG'), shutil.which('ffmpeg'), r'C:\ffmpeg\bin\ffmpeg.exe'])

SFIZZ = _first_existing([
    os.environ.get('CS_SFIZZ_RENDER'),
    shutil.which('sfizz_render'),
    _find_glob(TOOLS / 'bin' / 'sfizz', '**/sfizz_render.exe'),
    '/usr/bin/sfizz_render',
])
SFZ_DIR = Path(os.environ.get('CS_SFZ_DIR', str(ROOT.parent / 'soundbanks' / 'sfz')))


def _ascii_surge_vst3():
    """Surge XT on Windows ships its VST3 binary inside a bundle; pedalboard needs a
    plain ASCII path to a single VST3 binary. Prepare a cached copy when possible."""
    cache = TOOLS / 'cache' / 'SurgeXT.vst3'
    candidates = [
        os.environ.get('CS_SURGE'),
        _find_glob(TOOLS / 'bin' / 'surge', '**/x86_64-win/Surge XT.vst3'),
        _find_glob(Path(os.path.expanduser('~')) / 'vst3', 'SurgeXT_single.vst3'),
        '/usr/lib/vst3/Surge XT.vst3',
        '/Library/Audio/Plug-Ins/VST3/Surge XT.vst3',
    ]
    src = _first_existing(candidates)
    if not src:
        return None
    if all(ord(c) < 128 for c in src) and Path(src).is_file() and src.lower().endswith('.vst3'):
        # Bundle binary paths are accepted too, but the cache keeps load times predictable.
        pass
    try:
        if not cache.exists():
            cache.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(src, cache)
        return str(cache)
    except Exception:
        return src if all(ord(c) < 128 for c in src) else None


SURGE_VST3 = _ascii_surge_vst3()


def ensure_dirs():
    for d in (MIDI_DIR, WAV_DIR, FINAL_DIR, OUT_DIR):
        d.mkdir(parents=True, exist_ok=True)


def report():
    print('[env] SR=%d BPM=%.1f bars=%d loop=%.3fs (%d samples) + tail %.1fs' % (SR, BPM, BARS, LOOP_SEC, N_LOOP, TAIL_SEC))
    print('[env] fluidsynth:', FLUIDSYNTH or 'MISSING')
    print('[env] surge vst3 :', SURGE_VST3 or 'MISSING')
    print('[env] sfizz      :', SFIZZ or 'MISSING')
    print('[env] ffmpeg     :', FFMPEG or 'MISSING')
    for k, p in SF2.items():
        print('[env] sf2 %-9s: %s (%s)' % (k, 'OK' if Path(p).exists() else 'MISSING', p))
