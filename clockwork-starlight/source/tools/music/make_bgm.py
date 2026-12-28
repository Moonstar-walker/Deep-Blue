"""One-command entry point for the Clockwork & Starlight BGM pipeline.

Usage:
    python make_bgm.py all        # render parts -> mix/master -> export OGG/WAV -> verify
    python make_bgm.py render     # only render instrument parts / drum kits (cached)
    python make_bgm.py mix        # only mix + export
    python make_bgm.py verify     # only verify exported files
"""
import json
import sys
import time

import config


def main():
    cmd = sys.argv[1] if len(sys.argv) > 1 else 'all'
    force = '--force' in sys.argv
    t0 = time.time()
    if cmd in ('all', 'render'):
        import render
        config.report()
        render.render_all(force=force)
    if cmd in ('all', 'mix'):
        import mix_master
        folded, stats = mix_master.mix()
        mix_master.export(folded)
        with open(config.BUILD / 'mix_stats.json', 'w') as f:
            json.dump(stats, f, indent=1)
    if cmd in ('all', 'verify', 'mix'):
        import verify_bgm
        ok = verify_bgm.main()
        if not ok:
            sys.exit(1)
    print('[done] %s in %.1fs' % (cmd, time.time() - t0))


if __name__ == '__main__':
    main()