"""Run from the Studio directory with python3 -m unittest discover -s tests -p test_render.py."""
import json
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
import unittest

from PIL import Image, ImageChops, ImageStat

from studio.render import render, still


class ExportTests(unittest.TestCase):
    def setUp(self):
        root = TemporaryDirectory()
        self.addCleanup(root.cleanup)
        self.assets = Path(root.name)
        self.out = self.assets / "export"
        for name, color in [("a.jpg", "red"), ("b.jpg", "blue")]:
            Image.new("RGB", (420, 500), color).save(self.assets / name)
        self.project = dict(title="Satrançta üç hamle", music=False, format="reel", scenes=[
            dict(image="a.jpg", text="Önce siyahın hamlesini düşünün.", duration=1),
            dict(image="b.jpg", text="Bir sonraki hamle ne olabilir?", duration=1.5),
        ])

    def test_still_dimensions_and_preview(self):
        for name, size in [("x", (1600, 900)), ("post", (1080, 1350))]:
            self.project["format"] = name
            self.project["scenes"][0]["text"] = "çŞÖİüğ" * 33
            preview = still(self.project, self.assets, 0)
            render(self.project, self.assets, self.out)
            with Image.open(self.out / "poster.jpg") as result:
                self.assertEqual(result.size, size)
                self.assertLess(max(ImageStat.Stat(ImageChops.difference(preview, result)).mean), 2)
            self.assertEqual([p.name for p in self.out.iterdir()], ["poster.jpg"])

    def test_bad_image_or_duration(self):
        scene = self.project["scenes"][0]
        scene["image"] = "../test.jpg"
        with self.assertRaises(ValueError):
            still(self.project, self.assets, 0)
        scene["duration"] = 31
        with self.assertRaises(ValueError):
            render(self.project, self.assets, self.out)
        self.assertFalse(list(self.out.iterdir()))

    def test_timeline_and_soundtrack(self):
        self.project["music"] = True
        subprocess.run(["ffmpeg", "-nostdin", "-loglevel", "error", "-f", "lavfi", "-i",
                        "sine=frequency=220:duration=0.9", str(self.assets/"full.flac")], check=True)
        render(self.project, self.assets, self.out)
        text = (self.out / "captions.srt").read_text(encoding="utf-8")
        self.assertIn("00:00:01,000 --> 00:00:02,500", text)
        self.assertIn(self.project["scenes"][0]["text"], text)
        raw = subprocess.check_output(["ffprobe", "-loglevel", "error", "-show_streams",
                                       "-of", "json", str(self.out / "video.mp4")])
        video, audio = json.loads(raw)["streams"]
        self.assertEqual(video["codec_name"], "h264")
        self.assertEqual(video["pix_fmt"], "yuv420p")
        self.assertEqual((video["width"], video["height"]), (1080, 1920))
        self.assertEqual(int(video["nb_frames"]), 75)
        self.assertEqual(audio["codec_name"], "aac")
        self.assertAlmostEqual(float(audio["duration"]), 2.5, delta=.03)


if __name__ == "__main__":
    unittest.main()
