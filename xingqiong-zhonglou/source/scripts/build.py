"""Inline all CSS / JS / images / audio into one self-contained HTML file."""
import base64
import glob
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

    # css links -> inline <style>
    for m in re.findall(r'<link[^>]+href="(src/[^"]+\.css)"[^>]*>', html):
        css = open(os.path.join(ROOT, m), encoding="utf-8").read()
        tag = re.search(r'<link[^>]+href="%s"[^>]*>' % re.escape(m), html).group(0)
        html = html.replace(tag, "<style>\n" + css + "\n</style>")
        print("inlined css:", m)

    # scripts -> inline <script>
    scripts = re.findall(r'<script src="(src/js/[^"]+)"></script>', html)
    for s in scripts:
        code = open(os.path.join(ROOT, s), encoding="utf-8").read()
        if "</script" in code.lower():
            code = code.replace("</script", "<\\/script")
        html = html.replace('<script src="%s"></script>' % s, "<script>\n" + code + "\n</script>")
    print("inlined scripts:", len(scripts))

    # discover every asset referenced from html / css / js sources
    paths = set()
    sources = [SRC] + glob.glob(os.path.join(ROOT, "src", "*.css")) + glob.glob(os.path.join(ROOT, "src", "js", "*.js"))
    for sp in sources:
        txt = open(sp, encoding="utf-8").read()
        paths.update(re.findall(r'assets/(?:img|audio)/[A-Za-z0-9_.\-]+', txt))
    paths = {p for p in paths if not p.endswith(("_", "-", ".")) and os.path.splitext(p)[1] != ""}
    missing = [p for p in sorted(paths) if not os.path.exists(os.path.join(ROOT, p.replace("/", os.sep)))]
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
    left = re.findall(r'(?:src|href|url\()\s*["\']?(assets/[^"\')]+)', html)
    if left:
        print("leftover asset refs:", left[:5])

    os.makedirs(OUT_DIR, exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as f:
        f.write(html)
    print("built", OUT, round(os.path.getsize(OUT) / 1024 / 1024, 2), "MB")


if __name__ == "__main__":
    main()