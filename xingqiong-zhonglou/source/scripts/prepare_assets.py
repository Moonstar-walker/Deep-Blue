import os
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, "assets", "raw")
IMG = os.path.join(ROOT, "assets", "img")
OLD = os.path.join(os.path.dirname(ROOT), "assets")
os.makedirs(IMG, exist_ok=True)


def save_jpg(src, dst, size, q=82):
    im = Image.open(src).convert("RGB")
    im = im.resize(size, Image.LANCZOS)
    im.save(os.path.join(IMG, dst), "JPEG", quality=q, optimize=True, progressive=True)
    print(dst, im.size, round(os.path.getsize(os.path.join(IMG, dst)) / 1024), "KB")


def save_cut(src, dst, max_h):
    im = Image.open(src).convert("RGBA")
    bbox = im.getbbox()
    if bbox:
        im = im.crop(bbox)
    w = round(im.width * max_h / im.height)
    im = im.resize((w, max_h), Image.LANCZOS)
    im.save(os.path.join(IMG, dst), "PNG", optimize=True)
    print(dst, im.size, round(os.path.getsize(os.path.join(IMG, dst)) / 1024), "KB")


if __name__ == "__main__":
    for name in ["title_bg", "stage_p1", "stage_p2", "stage_p3"]:
        save_jpg(os.path.join(RAW, name + ".jpg"), name + ".jpg", (720, 1280), 82)
    save_jpg(os.path.join(RAW, "boss_intro.jpg"), "boss_intro.jpg", (720, 960), 82)
    save_jpg(os.path.join(RAW, "ending_cg.jpg"), "ending_cg.jpg", (720, 960), 82)

    save_cut(os.path.join(RAW, "boss_fig_cut.png"), "boss_fig.png", 1000)
    for name in ["fig_zhaotie", "fig_linyi", "fig_bailu", "fig_chenmo"]:
        save_cut(os.path.join(RAW, name + "_cut.png"), name.replace("fig_", "fig_") + ".png", 560)

    save_cut(os.path.join(OLD, "hero-fig.png"), "fig_hero.png", 560)
    save_cut(os.path.join(OLD, "shen-fig.png"), "fig_shen.png", 560)

    save_jpg(os.path.join(OLD, "hero.jpg"), "cut_hero.jpg", (600, 800), 82)
    save_jpg(os.path.join(OLD, "shen-ult.jpg"), "cut_shen.jpg", (600, 800), 82)
    save_jpg(os.path.join(OLD, "hero-q.jpg"), "av_hero.jpg", (200, 200), 86)
    save_jpg(os.path.join(OLD, "shen-q.jpg"), "av_shen.jpg", (200, 200), 86)