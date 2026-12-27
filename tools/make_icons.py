#!/usr/bin/env python3
"""오늘의AI (OneulAI) v0.2 앱 아이콘 생성기 — Apple Blue 미니멀(자체 아이콘).
단색 Apple Blue(#007AFF) 스쿼클 + 흰색 'AI' — 그라데이션·글로우·그림자·장식 0.
사용: python3 tools/make_icons.py
"""
from PIL import Image, ImageDraw, ImageFont
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "app", "icons")
os.makedirs(OUT, exist_ok=True)

FONT_BOLD = "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf"
if not os.path.exists(FONT_BOLD):
    FONT_BOLD = "/usr/share/fonts/truetype/pickle-hwp/NotoSansCJKkr-Regular.ttf"

# Apple System Blue (라이트) — 단색
BLUE = (0, 122, 255, 255)   # #007AFF
WHITE = (255, 255, 255, 255)


def make_icon(size, maskable=False):
    S = 1024
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)

    # 단색 스쿼클 (maskable 은 꽉 찬 사각형)
    if maskable:
        d.rectangle([0, 0, S, S], fill=BLUE)
    else:
        d.rounded_rectangle([0, 0, S - 1, S - 1], radius=int(S * 0.225), fill=BLUE)

    # 흰색 'AI' — 가운데 정렬, 그라데이션·그림자 없음
    scale = 0.94 if maskable else 1.0
    font = ImageFont.truetype(FONT_BOLD, int(S * 0.40 * scale))
    text = "AI"
    bbox = d.textbbox((0, 0), text, font=font)
    tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
    tx = (S - tw) / 2 - bbox[0] - S * 0.012
    ty = (S - th) / 2 - bbox[1] + S * 0.022
    d.text((tx, ty), text, font=font, fill=WHITE)

    return img.resize((size, size), Image.LANCZOS).convert("RGBA")


def main():
    specs = [
        ("icon-512.png", 512, False),
        ("icon-192.png", 192, False),
        ("icon-maskable-512.png", 512, True),
        ("apple-touch-icon.png", 180, False),
        ("favicon-32.png", 32, False),
    ]
    for name, size, maskable in specs:
        img = make_icon(size, maskable=maskable)
        img.save(os.path.join(OUT, name))
        print("saved", name, size)
    # favicon.ico (16·32·48)
    ico = make_icon(64, maskable=False)
    ico.save(os.path.join(ROOT, "app", "favicon.ico"), sizes=[(16, 16), (32, 32), (48, 48)])


if __name__ == "__main__":
    main()
