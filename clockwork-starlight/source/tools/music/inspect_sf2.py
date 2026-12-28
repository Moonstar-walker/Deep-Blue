"""List presets (bank, program, name) inside a SoundFont .sf2/.sf3 file."""
import struct
import sys
import os


def list_presets(path):
    with open(path, 'rb') as f:
        data = f.read()
    if data[:4] != b'RIFF' or data[8:12] != b'sfbk':
        raise ValueError('not a soundfont: ' + path)
    pos = 12
    presets = []
    while pos + 8 <= len(data):
        cid = data[pos:pos + 4]
        size = struct.unpack('<I', data[pos + 4:pos + 8])[0]
        body = data[pos + 8:pos + 8 + size]
        if cid == b'LIST' and body[:4] == b'pdta':
            p = 4
            while p + 8 <= len(body):
                sid = body[p:p + 4]
                ssize = struct.unpack('<I', body[p + 4:p + 8])[0]
                sbody = body[p + 8:p + 8 + ssize]
                if sid == b'phdr':
                    for i in range(0, len(sbody) - 37, 38):
                        rec = sbody[i:i + 38]
                        name = rec[:20].split(b'\x00')[0].decode('latin-1', 'replace')
                        preset, bank = struct.unpack('<HH', rec[20:24])
                        if name:
                            presets.append((bank, preset, name))
                p += 8 + ssize + (ssize & 1)
        pos += 8 + size + (size & 1)
    return presets


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    for arg in sys.argv[1:]:
        print('==', os.path.basename(arg))
        try:
            for bank, preset, name in list_presets(arg):
                print(f'  bank={bank:3d} prog={preset:3d}  {name}')
        except Exception as e:
            print('  ERR', e)
