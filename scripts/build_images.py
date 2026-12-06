"""เตรียมภาพจาก pic/ ไปเป็นไฟล์ใช้งานใน public/images/

    python scripts/build_images.py

- คัดลอกภาพ WebP (ขนาดถูกต้องอยู่แล้ว) ไปตามโฟลเดอร์
- บีบอัด PNG โปร่งใสด้วยการลดจำนวนสี (256 สี คงความโปร่งใส)
- ทำภาพปกแบบจัตุรัส 480x480 สำหรับการ์ดมือถือ โดยเติมขอบด้วยสีพื้นของภาพ (ไม่ตัดวัตถุ)
- วาด avatar มาตรฐานใหม่ให้คม (แทนภาพที่มีรอยเปื้อน)
ไม่แก้ไฟล์ใน pic/
"""
import pathlib
import shutil
import sys

from PIL import Image, ImageDraw

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / "pic"
DST = ROOT / "public" / "images"
SKIP = {"brand/logo-concept.png"}          # แนวคิดโลโก้ ไม่ใช้ในแอป ต้องวาดใหม่เป็น SVG
SQUARE = 480
AVATAR_BG = (20, 48, 61)                  # #14303D
AVATAR_FG = (77, 179, 230)                # #4DB3E6

report = []


def kb(p):
    return p.stat().st_size / 1024


def edge_color(im):
    """สีพื้นเฉลี่ยจากขอบบนและล่างของภาพ ใช้เติมขอบภาพปกจัตุรัส"""
    rgb = im.convert("RGB")
    w, h = rgb.size
    strip = [rgb.getpixel((x, y)) for x in range(0, w, 8) for y in (2, h - 3)]
    return tuple(sum(c[i] for c in strip) // len(strip) for i in range(3))


def square_cover(src, dst):
    im = Image.open(src).convert("RGB")
    side = max(im.size)
    canvas = Image.new("RGB", (side, side), edge_color(im))
    canvas.paste(im, ((side - im.width) // 2, (side - im.height) // 2))
    canvas = canvas.resize((SQUARE, SQUARE), Image.LANCZOS)
    dst.parent.mkdir(parents=True, exist_ok=True)
    canvas.save(dst, "WEBP", quality=80, method=6)


def optimize_png(src, dst):
    im = Image.open(src).convert("RGBA")
    q = im.quantize(colors=256, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.FLOYDSTEINBERG)
    dst.parent.mkdir(parents=True, exist_ok=True)
    q.save(dst, "PNG", optimize=True)


def draw_avatar(dst, size=256):
    scale = 4                                # วาดใหญ่แล้วย่อเพื่อให้ขอบเรียบ
    S = size * scale
    im = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.ellipse([0, 0, S - 1, S - 1], fill=AVATAR_BG + (255,))
    head_r = int(S * 0.17)
    cx, cy = S // 2, int(S * 0.40)
    d.ellipse([cx - head_r, cy - head_r, cx + head_r, cy + head_r], fill=AVATAR_FG + (255,))
    body_w, body_top = int(S * 0.58), int(S * 0.62)
    body = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    ImageDraw.Draw(body).rounded_rectangle([cx - body_w // 2, body_top, cx + body_w // 2, int(S * 1.05)],
                                           radius=int(S * 0.22), fill=AVATAR_FG + (255,))
    mask = Image.new("L", (S, S), 0)
    ImageDraw.Draw(mask).ellipse([0, 0, S - 1, S - 1], fill=255)  # ตัดส่วนไหล่ที่เกินวงกลม
    im.paste(body, (0, 0), Image.composite(body.getchannel("A"), Image.new("L", (S, S), 0), mask))
    im = im.resize((size, size), Image.LANCZOS)
    dst.parent.mkdir(parents=True, exist_ok=True)
    im.save(dst, "PNG", optimize=True)


for src in sorted(p for p in SRC.rglob("*") if p.is_file()):
    rel = src.relative_to(SRC).as_posix()
    if rel in SKIP:
        report.append((rel, "ข้าม (แนวคิดโลโก้)", kb(src), None))
        continue
    dst = DST / rel
    dst.parent.mkdir(parents=True, exist_ok=True)
    if rel == "avatars/avatar-default.png":
        draw_avatar(dst)
        report.append((rel, "วาดใหม่ 256x256", kb(src), kb(dst)))
    elif src.suffix.lower() == ".png":
        optimize_png(src, dst)
        report.append((rel, "บีบอัด PNG 256 สี", kb(src), kb(dst)))
    else:
        shutil.copy2(src, dst)
        report.append((rel, "คัดลอก (ขนาดถูกต้องแล้ว)", kb(src), kb(dst)))
    if rel.startswith("covers/"):
        sq = DST / "covers" / "square" / src.name
        square_cover(src, sq)
        report.append(("covers/square/" + src.name, f"จัตุรัส {SQUARE}x{SQUARE}", None, kb(sq)))

print(f"{'ไฟล์':48} {'การทำ':26} {'เดิม KB':>8} {'ใหม่ KB':>8}")
for rel, action, before, after in report:
    b = f"{before:8.0f}" if before is not None else " " * 8
    a = f"{after:8.0f}" if after is not None else " " * 8
    print(f"{rel:48} {action:26} {b} {a}")
total = sum(p.stat().st_size for p in DST.rglob("*") if p.is_file()) / 1024
print(f"\nรวม public/images/: {total:.0f} KB, {sum(1 for p in DST.rglob('*') if p.is_file())} ไฟล์")
