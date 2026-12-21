"""Offline integration tests. Run from studio/ with Chromium and FFmpeg installed."""
import json
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from PIL import Image

from studio import film_export


class FilmExportTests(unittest.TestCase):
    def setUp(self):
        root = TemporaryDirectory()
        self.addCleanup(root.cleanup)
        self.assets = Path(root.name)
        self.output = self.assets / "out"
        for image, colour in (("bir.jpg", "red"), ("iki.jpg", "blue")):
            Image.new("RGB", (640, 360), colour).save(self.assets / image)
        self.project = dict(title="Sayı 01", design="film", format="reel", aspect="9:16",
                            music=False, volume=65, musicStart=2, scenes=[
            dict(image="bir.jpg", text="İlk sayı, ilk hamle", duration=1.11,
                 byline="Yayın ekibi", layout="cover", transition="cut"),
            dict(image="iki.jpg", text="Satranca ilk adım", duration=1.11,
                 layout="cover", transition="fade")])

    def probe(self):
        movie = self.output / "video.mp4"
        streams = subprocess.check_output(["ffprobe", "-loglevel", "error", "-show_streams",
                                           "-of", "json", str(movie)])
        raw = movie.read_bytes()
        self.assertLess(raw.index(b"moov"), raw.index(b"mdat"))
        return json.loads(streams)["streams"]

    def sample(self, at):
        return subprocess.check_output([
            "ffmpeg", "-nostdin", "-loglevel", "error", "-threads", "1", "-ss", str(at),
            "-i", str(self.output / "video.mp4"), "-frames:v", "1", "-filter_threads", "1",
            "-vf", "crop=32:32:100:260,scale=1:1", "-pix_fmt", "rgb24", "-f", "rawvideo", "pipe:1"])

    def test_reject_unsafe_or_invalid_input_before_browser(self):
        first = self.project["scenes"][0]
        (self.assets / "alias.jpg").symlink_to(self.assets / "bir.jpg")
        for name in ("../bir.jpg", "https://example.org/bir.jpg", "alias.jpg", "missing.jpg"):
            with self.subTest(image=name), self.assertRaises(ValueError):
                first["image"] = name
                film_export.render(self.project, self.assets, self.output)
        first["image"] = "bir.jpg"
        for seconds in (0, 31, float("nan")):
            with self.subTest(duration=seconds), self.assertRaises(ValueError):
                first["duration"] = seconds
                film_export.render(self.project, self.assets, self.output)
        self.assertFalse(self.output.exists())

    def test_no_partial_publication_after_failure(self):
        with patch.object(film_export, "_browser", side_effect=RuntimeError("test")):
            with self.assertRaises(RuntimeError):
                film_export.render(self.project, self.assets, self.output)
        self.assertEqual(list(self.output.iterdir()), [])

    def test_portrait_has_frame_accurate_cuts_and_looped_music(self):
        subprocess.run(["ffmpeg", "-nostdin", "-loglevel", "error", "-f", "lavfi", "-i",
                        "sine=frequency=220:duration=0.5", str(self.assets/"full.flac")], check=True)
        self.project["music"] = True
        film_export.render(self.project, self.assets, self.output)
        self.assertEqual({p.name for p in self.output.iterdir()},
                         {"video.mp4", "captions.srt", "poster.jpg"})
        captions = (self.output / "captions.srt").read_text(encoding="utf-8")
        self.assertIn("00:00:01,110 --> 00:00:02,220\nSatranca ilk adım", captions)
        with Image.open(self.output / "poster.jpg") as poster:
            self.assertEqual(poster.size, (1080, 1920))
        video, audio = self.probe()
        self.assertEqual((video["codec_name"], video["pix_fmt"]), ("h264", "yuv420p"))
        self.assertEqual((video["width"], video["height"]), (1080, 1920))
        self.assertEqual(int(video["nb_frames"]), 67)
        self.assertEqual(video["r_frame_rate"], "30/1")
        self.assertEqual(audio["codec_name"], "aac")
        self.assertAlmostEqual(float(audio["duration"]), 67/30, delta=.03)
        before, after = self.sample(.5), self.sample(1.7)
        self.assertGreater(before[0], before[2] + 70)
        self.assertGreater(after[2], after[0] + 70)

    def test_square_and_wide_without_music(self):
        self.project["scenes"] = self.project["scenes"][:1]
        self.project["scenes"][0].update(text="<b>Çalışma</b> ve Şah", duration=1, layout="paper")
        for aspect, size in (("1:1", (1080, 1080)), ("16:9", (1920, 1080))):
            with self.subTest(aspect=aspect):
                self.project["aspect"] = aspect
                film_export.render(self.project, self.assets, self.output)
                video, = self.probe()
                self.assertEqual((video["width"], video["height"]), size)
                self.assertEqual(int(video["nb_frames"]), 30)


if __name__ == "__main__":
    unittest.main()
