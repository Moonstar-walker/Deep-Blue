"""Inline all CSS / JS / images / audio into one self-contained HTML file."""
import base64
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "index.html")
OUT_DIR = os.path.join(ROOT, "dist")
OUT = os.path.join(OUT_DIR, "index.html")

MIME = {
    ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png",
    ".ogg": "audio/ogg", ".wav": "audio/wav", ".mp3": "audio/mpeg",
    ".webp": "image/webp", ".svg": "image/svg+xml",
}


def data_uri(rel):
    p = os.path.join(ROOT, rel.replace("/", os.sep))
    ext = os.path.splitext(p)[1].lower()
    with open(p, "rb") as f:
        b = f.read()
    mime = MIME.get(ext, "application/octet-stream")
    return "data:%s;base64,%s" % (mime, base64.b64encode(b).decode("ascii"))


def main():
    html = open(SRC, encoding="utf-8").read()

    # css
    css_path = os.path.join(ROOT, "src", "styles.css")
    css = open(css_path, encoding="utf-8").read()
    tag = '<link rel="stylesheet" href="src/styles.css" />'
    if tag not in html:
        # try single quotes or no self close
        m = re.search(r'<link[^>]+href="src/styles\.css"[^>]*>', html)
        if not m:
            raise SystemExit("css link not found")
        tag = m.group(0)
    html = html.replace(tag, "<style>\n" + css + "\n</style>")

    # js
    scripts = re.findall(r'<script src="(src/js/[^"]+)"></script>', html)
    for s in scripts:
        code = open(os.path.join(ROOT, s), encoding="utf-8").read()
        if "</script" in code.lower():
            code = code.replace("</script", "<\\/script")
        html = html.replace('<script src="%s"></script>' % s, "<script>\n" + code + "\n</script>")
    print("inlined scripts:", len(scripts))

    # assets referenced in ASSETS / AUDIO_FILES manifests + html
    assets_src = open(os.path.join(ROOT, "src", "js", "assets.js"), encoding="utf-8").read()
    paths = set(re.findall(r'"(assets/(?:img|audio)/[^"]+)"', assets_src))
    paths.update(re.findall(r'src="(assets/[^"]+)"', html))
    missing = [p for p in paths if not os.path.exists(os.path.join(ROOT, p))]
    if missing:
        print("missing assets:", missing)
        sys.exit(1)
    total = 0
    for rel in sorted(paths):
        uri = data_uri(rel)
        if rel not in html:
            print("warning: asset string not found in html:", rel)
        html = html.replace(rel, uri)
        total += len(uri)
    print("inlined assets:", len(paths), "b64 chars:", total)

    # sanity: no leftover local refs
    left = re.findall(r'(?:src|href)="(assets/[^"]+)"', html)
    if left:
        print("leftover asset refs:", left[:5])

    os.makedirs(OUT_DIR, exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as f:
        f.write(html)
    print("built", OUT, round(os.path.getsize(OUT) / 1024 / 1024, 2), "MB")


if __name__ == "__main__":
    main()