#!/usr/bin/env python3
# 🎨 額縁合成スクリプト
# 添付画像を額縁に入れた合成画像を生成する。
# 外部APIは使わず Pillow のみで完結する。

import argparse
import random
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont

# 🎨 額縁スタイル定義
# outer: 外側の色 / mid: 主面の色 / inner: 内側の色
# trim: 内側の細い飾り線の色 / mat: マット紙の色
STYLES = {
    "gold": {
        "outer": (122, 90, 28),
        "mid": (196, 154, 62),
        "light": (232, 197, 110),
        "inner": (140, 104, 34),
        "trim": (245, 222, 150),
        "mat": (248, 245, 238),
        "plate": (212, 175, 95),
        "plate_text": (62, 44, 12),
    },
    "wood": {
        "outer": (74, 47, 28),
        "mid": (122, 80, 48),
        "light": (156, 108, 68),
        "inner": (84, 54, 32),
        "trim": (196, 154, 102),
        "mat": (250, 246, 238),
        "plate": (196, 154, 102),
        "plate_text": (52, 34, 16),
    },
    "black": {
        "outer": (12, 12, 14),
        "mid": (34, 34, 38),
        "light": (72, 72, 80),
        "inner": (18, 18, 20),
        "trim": (150, 150, 158),
        "mat": (246, 246, 244),
        "plate": (52, 52, 58),
        "plate_text": (232, 232, 236),
    },
    "white": {
        "outer": (196, 196, 200),
        "mid": (238, 238, 240),
        "light": (255, 255, 255),
        "inner": (208, 208, 214),
        "trim": (176, 176, 184),
        "mat": (252, 252, 250),
        "plate": (226, 226, 230),
        "plate_text": (70, 70, 78),
    },
    "silver": {
        "outer": (110, 114, 122),
        "mid": (178, 184, 194),
        "light": (226, 231, 238),
        "inner": (128, 133, 142),
        "trim": (240, 244, 248),
        "mat": (247, 248, 250),
        "plate": (196, 201, 210),
        "plate_text": (52, 56, 64),
    },
}

MAX_INNER = 1400
MAX_PIXELS = 6000


def load_image(path):
    # 🎨 画像を読み込み、大きすぎるものは上限まで縮小する
    # 縦横比は常に保つ（引き伸ばさない）
    img = Image.open(path)
    img.verify()
    img = Image.open(path)
    if img.width > MAX_PIXELS or img.height > MAX_PIXELS:
        raise ValueError("image too large")
    img = img.convert("RGBA")
    scale = min(1.0, MAX_INNER / max(img.width, img.height))
    if scale < 1.0:
        img = img.resize(
            (max(1, round(img.width * scale)), max(1, round(img.height * scale))),
            Image.LANCZOS,
        )
    return img


# 🎨 銘板テキストを額縁の幅に収める
# 💡 まず文字を小さくし、それでも収まらなければ末尾を「…」で省略する。
# 銘板が額縁からはみ出して左右が切れるのを防ぐ。
def fit_plate_text(draw, text, font_path, font_bold_path, max_plate_w, initial_size):
    def load_font(size):
        try:
            return ImageFont.truetype(font_bold_path or font_path, size)
        except Exception:
            return ImageFont.truetype(font_path, size)

    def text_width(value, font):
        bbox = draw.textbbox((0, 0), value, font=font)
        return bbox[2] - bbox[0]

    font_size = initial_size
    font = load_font(font_size)
    while font_size > 11:
        pad_x = round(font_size * 0.9)
        if text_width(text, font) + pad_x * 2 <= max_plate_w:
            return text, font, font_size
        font_size -= 2
        font = load_font(font_size)
    pad_x = round(font_size * 0.9)
    max_text_w = max(1, max_plate_w - pad_x * 2)
    if text_width(text, font) <= max_text_w:
        return text, font, font_size
    # 🎨 最小サイズでも収まらない場合は省略記号付きで切り詰める
    truncated = text
    while truncated and text_width(truncated + "…", font) > max_text_w:
        truncated = truncated[:-1]
    return (truncated + "…" if truncated else "…"), font, font_size


def compose(img, style_name, shadow, title, author, font_path, font_bold_path):
    style = STYLES[style_name]
    iw, ih = img.size
    base = max(iw, ih)
    mat_w = max(18, round(base * 0.045))
    frame_w = max(28, round(base * 0.065))

    framed_w = iw + (mat_w + frame_w) * 2
    framed_h = ih + (mat_w + frame_w) * 2

    # 🎨 額縁の描画（面取りの陰影つき）
    framed = Image.new("RGBA", (framed_w, framed_h), style["mid"] + (255,))
    d = ImageDraw.Draw(framed)
    # 🎨 枠の断面プロファイル: (位置割合, 色)
    profile = [
        (0.00, style["outer"]),
        (0.08, style["light"]),
        (0.20, style["mid"]),
        (0.70, style["mid"]),
        (0.84, style["inner"]),
        (0.94, style["trim"]),
        (1.00, style["inner"]),
    ]
    for i in range(frame_w):
        t = i / max(1, frame_w - 1)
        color = profile[-1][1]
        for j in range(len(profile) - 1):
            t0, c0 = profile[j]
            t1, c1 = profile[j + 1]
            if t0 <= t <= t1:
                f = 0 if t1 == t0 else (t - t0) / (t1 - t0)
                color = tuple(round(c0[k] + (c1[k] - c0[k]) * f) for k in range(3))
                break
        d.rectangle([i, i, framed_w - 1 - i, framed_h - 1 - i], outline=color + (255,))

    if style_name == "wood":
        # 🎨 木目の筋をランダムに薄く重ねる
        rng = random.Random(42)
        overlay = Image.new("RGBA", (framed_w, framed_h), (0, 0, 0, 0))
        od = ImageDraw.Draw(overlay)
        for _ in range(220):
            y = rng.randrange(framed_h)
            x0 = rng.randrange(framed_w)
            length = rng.randrange(40, 260)
            alpha = rng.randrange(10, 34)
            od.line([(x0, y), (x0 + length, y + rng.randrange(-2, 3))],
                    fill=(40, 24, 12, alpha), width=1)
        # 🎨 開口部（マット＋画像の領域）には木目を残さない
        od.rectangle(
            [frame_w, frame_w, framed_w - frame_w, framed_h - frame_w],
            fill=(0, 0, 0, 0),
        )
        framed = Image.alpha_composite(framed, overlay)
        d = ImageDraw.Draw(framed)

    # 🎨 マット紙と画像を貼る
    d.rectangle(
        [frame_w, frame_w, framed_w - frame_w - 1, framed_h - frame_w - 1],
        fill=style["mat"] + (255,),
    )
    # 🎨 マットの内側に細い線を入れる
    inset = frame_w + max(4, mat_w // 3)
    d.rectangle(
        [inset, inset, framed_w - inset - 1, framed_h - inset - 1],
        outline=(0, 0, 0, 36),
    )
    img_x = frame_w + mat_w
    img_y = frame_w + mat_w
    framed.alpha_composite(img, (img_x, img_y))

    # 🎨 内側の陰影（額縁が画像へ落とす影）
    depth = max(10, round(base * 0.018))
    shade = Image.new("RGBA", (iw, ih), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shade)
    for i in range(depth):
        alpha = round(90 * (1 - i / depth) ** 2)
        sd.rectangle([i, i, iw - 1 - i, ih - 1 - i], outline=(0, 0, 0, alpha))
    framed.alpha_composite(shade, (img_x, img_y))

    # 🎨 銘板（タイトル・作者名）
    plate_text = ""
    if title and author:
        plate_text = f"{title}　／　{author}"
    elif title:
        plate_text = title
    elif author:
        plate_text = author
    if plate_text:
        # 🎨 銘板は額縁幅の92%までに収める（長文は省略記号で切り詰める）
        plate_text, font, font_size = fit_plate_text(
            d,
            plate_text,
            font_path,
            font_bold_path,
            max_plate_w=round(framed_w * 0.92),
            initial_size=max(16, round(frame_w * 0.42)),
        )
        bbox = d.textbbox((0, 0), plate_text, font=font)
        text_w = bbox[2] - bbox[0]
        text_h = bbox[3] - bbox[1]
        pad_x = round(font_size * 0.9)
        pad_y = round(font_size * 0.38)
        plate_w = text_w + pad_x * 2
        plate_h = text_h + pad_y * 2
        plate_x = (framed_w - plate_w) // 2
        plate_y = framed_h - frame_w + (frame_w - plate_h) // 2
        # 🎨 銘板の小さな影と本体
        d.rounded_rectangle(
            [plate_x + 2, plate_y + 3, plate_x + plate_w + 2, plate_y + plate_h + 3],
            radius=4, fill=(0, 0, 0, 90),
        )
        d.rounded_rectangle(
            [plate_x, plate_y, plate_x + plate_w, plate_y + plate_h],
            radius=4, fill=style["plate"] + (255,),
            outline=style["outer"] + (255,), width=1,
        )
        d.text(
            (plate_x + pad_x - bbox[0], plate_y + pad_y - bbox[1]),
            plate_text, font=font, fill=style["plate_text"] + (255,),
        )

    if not shadow:
        return framed

    # 🎨 壁に掛けたようなドロップシャドウ
    margin = max(48, round(base * 0.09))
    canvas_w = framed_w + margin * 2
    canvas_h = framed_h + margin * 2
    canvas = Image.new("RGBA", (canvas_w, canvas_h), (233, 230, 224, 255))
    # 🎨 壁のわずかな明暗
    wall = Image.new("L", (1, canvas_h))
    for y in range(canvas_h):
        wall.putpixel((0, y), round(238 - 22 * y / canvas_h))
    wall = wall.resize((canvas_w, canvas_h))
    canvas = Image.merge("RGBA", (wall, wall, wall, Image.new("L", (canvas_w, canvas_h), 255)))
    shadow_layer = Image.new("RGBA", (canvas_w, canvas_h), (0, 0, 0, 0))
    sd2 = ImageDraw.Draw(shadow_layer)
    offset_x = round(margin * 0.28)
    offset_y = round(margin * 0.42)
    sd2.rectangle(
        [margin + offset_x, margin + offset_y,
         margin + offset_x + framed_w, margin + offset_y + framed_h],
        fill=(30, 28, 24, 150),
    )
    shadow_layer = shadow_layer.filter(ImageFilter.GaussianBlur(radius=margin * 0.32))
    canvas = Image.alpha_composite(canvas, shadow_layer)
    canvas.alpha_composite(framed, (margin, margin))
    return canvas


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("input")
    parser.add_argument("output")
    parser.add_argument("--style", default="gold", choices=sorted(STYLES))
    parser.add_argument("--shadow", default="true", choices=["true", "false"])
    parser.add_argument("--title", default="")
    parser.add_argument("--author", default="")
    parser.add_argument("--font", required=True)
    parser.add_argument("--font-bold", default="")
    args = parser.parse_args()
    try:
        img = load_image(args.input)
    except Exception as error:
        print(f"invalid image: {error}", file=sys.stderr)
        return 2
    result = compose(
        img, args.style, args.shadow == "true",
        args.title.strip()[:60], args.author.strip()[:40],
        args.font, args.font_bold,
    )
    result.convert("RGB").save(args.output, "PNG", optimize=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
