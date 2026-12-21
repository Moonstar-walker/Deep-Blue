"""Compress legacy 异变纪元 demo assets (CGS / lobby / icons) into assets/img for the unified game."""
import os
import glob
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OLD = os.path.join(os.path.dirname(ROOT), "assets")
OUT = os.path.join(ROOT, "assets", "img")


def save_jpg(src, dst, size=None, q=82):
    im = Image.open(os.path.join(OLD, src)).convert("RGB")
    if size:
        im = im.resize(size, Image.LANCZOS)
    im.save(os.path.join(OUT, dst), "JPEG", quality=q, optimize=True)
    return os.path.getsize(os.path.join(OUT, dst))


def save_png(src, dst, height=None):
    im = Image.open(os.path.join(OLD, src)).convert("RGBA")
    if height and im.height != height:
        w = round(im.width * height / im.height)
        im = im.resize((w, height), Image.LANCZOS)
    im.save(os.path.join(OUT, dst), "PNG", optimize=True)
    return os.path.getsize(os.path.join(OUT, dst))


def main():
    total = 0
    for i in range(1, 7):
        total += save_jpg("cg%d.jpg" % i, "cg%d.jpg" % i, (720, 1280), 80)
    raw = os.path.join(ROOT, "assets", "raw", "shell")
    if os.path.exists(os.path.join(raw, "bg_teach_src.jpg")):
        for nm in ["bg_teach", "bg_lib"]:
            im = Image.open(os.path.join(raw, nm + "_src.jpg")).convert("RGB").resize((720, 1280), Image.LANCZOS)
            p = os.path.join(OUT, nm + ".jpg")
            im.save(p, "JPEG", quality=82, optimize=True)
            total += os.path.getsize(p)
    else:
        total += save_jpg("battle-bg.jpg", "bg_teach.jpg", (720, 1280), 82)
        total += save_jpg("lib-bg.jpg", "bg_lib.jpg", (720, 1280), 82)
    total += save_jpg("scene.jpg", "bg_scene.jpg", (720, 405), 84)
    total += save_png("hero-fig.png", "hero_stand.png", 900)
    total += save_jpg("hero-q.jpg", "hero_q.jpg", (320, 320), 85)
    total += save_jpg("hero.jpg", "hero_card.jpg", (540, 810), 82)
    total += save_jpg("shen-q.jpg", "shen_q.jpg", (320, 320), 85)
    total += save_jpg("shen-card.jpg", "shen_card.jpg", None, 82)
    total += save_jpg("shen-pose.jpg", "shen_pose.jpg", None, 82)
    total += save_jpg("shen-ult.jpg", "shen_ult.jpg", None, 82)
    n = 0
    for p in sorted(glob.glob(os.path.join(OLD, "it_*.jpg"))):
        name = os.path.basename(p)
        total += save_jpg(name, name, (160, 160), 80)
        n += 1
    for p in sorted(glob.glob(os.path.join(OLD, "x_*.jpg"))):
        name = os.path.basename(p)
        if name == "x_poster.jpg":
            total += save_jpg(name, name, (360, 640), 80)
        elif name == "x_frameMyth.jpg":
            total += save_jpg(name, name, (256, 256), 82)
        else:
            total += save_jpg(name, name, (160, 160), 80)
        n += 1
    print("icon count:", n, "total added MB:", round(total / 1024 / 1024, 2))


if __name__ == "__main__":
    main()