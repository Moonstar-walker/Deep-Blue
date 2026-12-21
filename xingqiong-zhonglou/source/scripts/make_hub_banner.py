import os
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SHOTS = os.path.join(ROOT, "shots")
W, H = 1280, 800

bg = Image.new("RGB", (W, H), (8, 5, 20))
glow = Image.new("RGB", (W, H), (0, 0, 0))
gd = ImageDraw.Draw(glow)
gd.ellipse([-160, -220, 620, 560], fill=(70, 40, 140))
gd.ellipse([720, -160, 1420, 540], fill=(110, 70, 30))
gd.ellipse([330, 420, 980, 980], fill=(30, 50, 120))
glow = glow.filter(ImageFilter.GaussianBlur(150))
bg = Image.blend(bg, glow, 0.75)
black = Image.new("RGB", (W, H), (0, 0, 0))

panels = [("01_title.png", 40, 40), ("29_restart.png", 438, 20), ("07_cutin.png", 836, 40)]
pw, ph = 405, 720
for name, x, y in panels:
    im = Image.open(os.path.join(SHOTS, name)).convert("RGB").resize((pw, ph), Image.LANCZOS)
    mask = Image.new("L", (pw, ph), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, pw - 1, ph - 1], radius=26, fill=255)
    sh = Image.new("L", (W, H), 0)
    ImageDraw.Draw(sh).rounded_rectangle([x - 12, y + 20, x + pw + 12, y + ph + 28], radius=36, fill=190)
    sh = sh.filter(ImageFilter.GaussianBlur(22))
    bg = Image.composite(black, bg, sh)
    bg.paste(im, (x, y), mask)
    d = ImageDraw.Draw(bg)
    d.rounded_rectangle([x, y, x + pw - 1, y + ph - 1], radius=26, outline=(255, 222, 160), width=2)

out = os.path.join(SHOTS, "hub_banner.jpg")
bg.save(out, "JPEG", quality=88, optimize=True)
print("saved", out, os.path.getsize(out) // 1024, "KB")
bg.resize((640, 400)).save(os.path.join(SHOTS, "_hub_banner_small.jpg"), quality=85)