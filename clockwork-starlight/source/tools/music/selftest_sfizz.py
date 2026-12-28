import config, backends, numpy as np, soundfile as sf, tempfile, os
from pathlib import Path
tmp = Path(config.BUILD/'sfz_selftest'); tmp.mkdir(parents=True, exist_ok=True)
sr=44100; t=np.arange(int(sr*1.2))/sr
sig=(np.sin(2*np.pi*220*t)*np.exp(-t*3.0)*0.8).astype('float32')
sf.write(str(tmp/'tone.wav'), sig, sr)
(tmp/'test.sfz').write_text('<region> sample=tone.wav lokey=0 hikey=127 pitch_keycenter=57 loop_mode=no_loop\n', encoding='ascii')
mid = tmp/'test.mid'
backends.write_midi(mid, [{'channel':0,'notes':[(0.0,0.5,57,100)]}], 1.0)
sb = backends.SfizzBackend()
a = sb.render(tmp/'test.sfz', mid, tmp/'out.wav')
print('sfizz selftest: shape', a.shape, 'peak=%.3f' % float(abs(a).max()), 'rms=%.4f' % float(np.sqrt(np.mean(a**2))))
assert float(abs(a).max()) > 0.3
print('SFIZZ BACKEND OK')
