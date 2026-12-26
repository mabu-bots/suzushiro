# 🎨 /frame 合成スクリプトのテスト（Python / Pillow）
# 💡 CI の frame-image ジョブと手元で実行する（node:test とは別系統）。

import importlib.util
import pathlib
import unittest

from PIL import Image, ImageDraw

ROOT = pathlib.Path(__file__).resolve().parent.parent
FONT = str(ROOT / "assets" / "fonts" / "NotoSansJP-Regular.ttf")
FONT_BOLD = str(ROOT / "assets" / "fonts" / "NotoSansJP-Bold.ttf")

spec = importlib.util.spec_from_file_location(
    "frame_image", ROOT / "scripts" / "frame_image.py"
)
frame_image = importlib.util.module_from_spec(spec)
spec.loader.exec_module(frame_image)


class FitPlateTextTest(unittest.TestCase):
    # 🎨 短い銘板はそのまま表示される
    def test_short_text_is_kept(self):
        draw = ImageDraw.Draw(Image.new("RGB", (800, 100)))
        text, _font, _size = frame_image.fit_plate_text(
            draw, "検証タイトル　／　検証作者", FONT, FONT_BOLD, 700, 18
        )
        self.assertEqual(text, "検証タイトル　／　検証作者")

    # 🎨 上限いっぱいの長文（タイトル60字＋作者40字）でも額縁幅に収まる
    def test_long_text_fits_plate_width(self):
        draw = ImageDraw.Draw(Image.new("RGB", (800, 100)))
        long_text = "あ" * 60 + "　／　" + "い" * 40
        max_plate_w = round(828 * 0.92)
        text, font, font_size = frame_image.fit_plate_text(
            draw, long_text, FONT, FONT_BOLD, max_plate_w, 18
        )
        bbox = draw.textbbox((0, 0), text, font=font)
        pad_x = round(font_size * 0.9)
        self.assertLessEqual(bbox[2] - bbox[0] + pad_x * 2, max_plate_w)
        self.assertTrue(text.endswith("…"))

    # 🎨 小さい画像でも銘板が額縁からはみ出さない
    def test_small_image_plate_fits(self):
        draw = ImageDraw.Draw(Image.new("RGB", (200, 100)))
        text, font, font_size = frame_image.fit_plate_text(
            draw, "あ" * 60, FONT, FONT_BOLD, round(192 * 0.92), 16
        )
        bbox = draw.textbbox((0, 0), text, font=font)
        pad_x = round(font_size * 0.9)
        self.assertLessEqual(bbox[2] - bbox[0] + pad_x * 2, round(192 * 0.92))

    # 🎨 合成結果の寸法と銘板付きでも例外にならないこと
    def test_compose_with_long_plate(self):
        img = Image.new("RGBA", (640, 480), (70, 110, 180, 255))
        result = frame_image.compose(
            img, "gold", False, "あ" * 60, "い" * 40, FONT, FONT_BOLD
        )
        self.assertGreater(result.width, 640)
        self.assertGreater(result.height, 480)


if __name__ == "__main__":
    unittest.main()
