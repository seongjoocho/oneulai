#!/usr/bin/env python3
"""오늘의AI (OneulAI) 앱 아이콘 생성기 — 자체 아이콘(로고 미사용).
인디고 그라디언트 스쿼클 + 흰색 'AI' + 옐로 스파크 점.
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


def lerp(a, b, t):
    return tuple(int(round(a[i] + (b[i] - a[i]) * t)) for i in range(3))


def make_icon(size, maskable=False):
    S = 1024
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    # 대각 그라디언트 배경
    bg = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    px = bg.load()
    c0, c1 = (123, 123, 255), (75, 73, 214)
    for y in range(S):
        for x in range(0, S, 4):
            t = (x / S * 0.55 + y / S * 0.45)
            col = lerp(c0, c1, t)
            for k in range(4):
                if x + k < S:
                    px[x + k, y] = (*col, 255)
    # 스쿼클 마스크 (maskable 은 꽉 찬 사각형)
    mask = Image.new("L", (S, S), 0)
    md = ImageDraw.Draw(mask)
    if maskable:
        md.rectangle([0, 0, S, S], fill=255)
    else:
        md.rounded_rectangle([0, 0, S - 1, S - 1], radius=int(S * 0.225), fill=255)
    img.paste(bg, (0, 0), mask)
    d = ImageDraw.Draw(img)

    # 우상단 소프트 하이라이트
    hl = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    hd = ImageDraw.Draw(hl)
    hd.ellipse([S * 0.42, -S * 0.18, S * 1.12, S * 0.52], fill=(255, 255, 255, 34))
    img = Image.alpha_composite(img, Image.composite(hl, Image.new("RGBA", (S, S), (0, 0, 0, 0)), mask))
    d = ImageDraw.Draw(img)

    scale = 0.94 if maskable else 1.0
    font = ImageFont.truetype(FONT_BOLD, int(S * 0.40 * scale))
    text = "AI"
    bbox = d.textbbox((0, 0), text, font=font)
    tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
    tx = (S - tw) / 2 - bbox[0] - S * 0.012
    ty = (S - th) / 2 - bbox[1] + S * 0.022
    # 그림자 텍스트
    d.text((tx, ty + S * 0.012), text, font=font, fill=(30, 28, 110, 90))
    d.text((tx, ty), text, font=font, fill=(255, 255, 255, 255))

    # 옐로 스파크 점 (오늘의 '빛')
    r = S * 0.052 * scale
    cx, cy = S * 0.735, S * 0.285
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(255, 214, 10, 255))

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
