import os
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IMG = os.path.join(ROOT, "assets", "img")

BOXES = {
    "av_zhaotie": ("fig_zhaotie.png", (98, 0, 268, 170)),
    "av_linyi": ("fig_linyi.png", (58, 8, 238, 188)),
    "av_bailu": ("fig_bailu.png", (132, 62, 308, 238)),
    "av_chenmo": ("fig_chenmo.png", (55, 2, 225, 172)),
    "av_boss": ("boss_intro.jpg", (215, 176, 535, 496)),
}


def bg(size):
    g = Image.new("RGB", size, (18, 14, 36))
    d = ImageDraw.Draw(g)
    for y in range(size[1]):
        t = y / size[1]
        d.line([(0, y), (size[0], y)], fill=(int(24 + 30 * t), int(16 + 16 * t), int(46 + 44 * t)))
    return g.convert("RGBA")


def make(name):
    fn, box = BOXES[name]
    im = Image.open(os.path.join(IMG, fn)).convert("RGBA").crop(box).resize((200, 200), Image.LANCZOS)
    base = bg((200, 200))
    base.alpha_composite(im)
    base.convert("RGB").save(os.path.join(IMG, name + ".jpg"), "JPEG", quality=88)
    print(name, "ok")


for n in BOXES:
    make(n)

sheet = Image.new("RGB", (200 * 6, 200), (10, 8, 20))
for i, n in enumerate(["av_hero", "av_shen", "av_zhaotie", "av_linyi", "av_bailu", "av_chenmo"]):
    sheet.paste(Image.open(os.path.join(IMG, n + ".jpg")).resize((200, 200)), (i * 200, 0))
sheet.save(os.path.join(ROOT, "shots", "_avatars.jpg"), quality=90)