"""Render the editor's HTML/CSS timeline in an isolated browser, one frame at a time."""
from base64 import b64decode, b64encode
from contextlib import contextmanager
from io import BytesIO
import math
import os
from pathlib import Path
import re
import subprocess
import tempfile
import time

from PIL import Image

STATIC = Path(__file__).resolve().parent / "static"
SIZES = {"9:16": (1080, 1920), "16:9": (1920, 1080), "1:1": (1080, 1080)}
FPS = 30
ASSET_NAME = re.compile(r"[a-zA-Z0-9_-]{1,48}\.jpg")
FONT = re.compile(r"""url\(\s*['"]?(fonts/[a-zA-Z0-9_-]+\.woff2)['"]?\s*\)""")


def _asset(folder, name):
    path = folder / name
    if path.is_symlink() or not path.is_file() or path.resolve().parent != folder:
        raise ValueError("Medya dosyası bulunamadı.")
    return path


def _jpeg(path, budget):
    # The server already re-encodes uploads as JPEG. Cap the browser's decoded
    # bitmap budget even when all 25 scenes use different large photographs.
    with Image.open(path, formats=("JPEG",)) as image:
        pixels = image.width * image.height
        if pixels > 18_000_000:
            raise ValueError("Görsel çok büyük.")
        ratio = math.sqrt(budget / pixels)
        if ratio < 1:
            with BytesIO() as stream:
                size = tuple(max(1, int(d * ratio)) for d in image.size)
                image.thumbnail(size, Image.Resampling.LANCZOS)
                image.convert("RGB").save(stream, "JPEG", quality=94)
                data = stream.getvalue()
        else:
            data = path.read_bytes()
    return "data:image/jpeg;base64," + b64encode(data).decode("ascii")


def _css():
    def embed(match):
        font = b64encode((STATIC / match[1]).read_bytes()).decode("ascii")
        return f"url('data:font/woff2;base64,{font}')"

    return FONT.sub(embed, (STATIC / "film.css").read_text(encoding="utf-8"))


def _stamp(seconds):
    sec, ms = divmod(round(seconds * 1000), 1000)
    return f"{sec//3600:02}:{sec//60%60:02}:{sec%60:02},{ms:03}"


def _timeline(project, assets):
    scenes = project["scenes"]
    if project["aspect"] not in SIZES or not 1 <= len(scenes) <= 25:
        raise ValueError("Görüntü oranını ve sahne sayısını kontrol et.")
    files, subtitles, cursor = {}, [], 0.
    for i, scene in enumerate(scenes, 1):
        name = scene["image"]
        if not ASSET_NAME.fullmatch(name):
            raise ValueError("Görsel adı geçersiz.")
        files[name] = _asset(assets, name)
        duration = float(scene["duration"])
        if not 1 <= duration <= 30 or cursor + duration > 180.000001:
            raise ValueError("Sahne süresi 1–30 saniye, video en fazla 3 dakika olabilir.")
        text = " ".join(scene["text"].split())
        subtitles.append(f"{i}\n{_stamp(cursor)} --> {_stamp(cursor + duration)}\n{text}\n\n")
        cursor += duration
    # Round the complete timeline just once. Per-scene rounding drifts across cuts.
    return files, "".join(subtitles), round(cursor * FPS)


@contextmanager
def _browser(project, images):
    from playwright.sync_api import sync_playwright

    width, height = SIZES[project["aspect"]]
    with sync_playwright() as pw:
        # Never pass Studio credentials or cookies to the rendering page.
        env = {k: os.environ[k] for k in ("PATH", "HOME", "LANG", "TMPDIR") if k in os.environ}
        browser = pw.chromium.launch(executable_path=os.environ.get("STUDIO_CHROMIUM") or None,
                                     headless=True, env=env)
        try:
            context = browser.new_context(viewport={"width": width, "height": height},
                                          offline=True, service_workers="block", locale="tr-TR")
            context.route("**/*", lambda route: route.abort())
            page = context.new_page()
            page.set_content("""<!doctype html><html lang="tr"><head>
                <meta http-equiv="Content-Security-Policy" content="default-src 'none';
                style-src 'unsafe-inline'; img-src data:; font-src data:; base-uri 'none'">
                <style>body{margin:0;overflow:hidden}main{width:100vw;height:100vh}</style>
                </head><body><main></main></body></html>""")
            page.add_style_tag(content=_css())
            # Only the installed engine is evaluated as code. Project text, filenames
            # and image bytes cross the boundary as structured arguments.
            page.evaluate("() => {\n" + (STATIC / "film.js").read_text(encoding="utf-8") + "\n}")
            page.evaluate("() => { window.images = new Map() }")
            budget = min(1920 * 1080, 32_000_000 // len(images))
            for name, path in images.items():
                page.evaluate("([name, url]) => { images.set(name, url) }", [name, _jpeg(path, budget)])
            page.evaluate("""async project => {
                const [w,h] = StudioFilm.size(project.aspect)
                if (w !== innerWidth || h !== innerHeight) throw Error('Video boyutu değişti.')
                window.movie = StudioFilm.mount(document.querySelector('main'), project,
                                                 name => images.get(name))
                await movie.ready
                await document.fonts.ready
            }""", project)
            yield context.new_cdp_session(page)
        finally:
            browser.close()


def _command(project, assets, duration):
    cmd = ["ffmpeg", "-nostdin", "-loglevel", "error", "-filter_threads", "1", "-threads", "1",
           "-probesize", "32", "-f", "image2pipe", "-framerate", str(FPS), "-c:v", "mjpeg", "-i", "pipe:0"]
    if project.get("music"):
        offset = float(project.get("musicStart", 0))
        volume = float(project.get("volume", 75))
        if not 0 <= offset <= 30 or not 0 <= volume <= 100:
            raise ValueError("Müzik ayarlarını kontrol et.")
        cmd += ["-stream_loop", "-1", "-threads", "1", "-i", str(_asset(assets, "full.flac")),
                "-c:a", "aac", "-threads:a", "1", "-ar", "48000", "-b:a", "192k",
                "-af", f"atrim=start={offset},asetpts=PTS-STARTPTS,volume={volume/100},"
                       f"afade=t=out:st={duration-.6:.6f}:d=0.6"]
    return cmd + ["-t", f"{duration:.8f}", "-vf",
                  "scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p",
                  "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
                  "-c:v", "libx264", "-preset", "veryfast", "-crf", "17", "-threads:v", "1",
                  "-x264-params", "rc-lookahead=4:bframes=2", "-g", "60",
                  "-movflags", "+faststart", "video.mp4"]


def render(project: dict, assets: Path, output: Path):
    """Prepare a complete export before exposing any files to the Studio job queue."""
    assets, output = Path(assets).resolve(), Path(output)
    images, subtitles, frames = _timeline(project, assets)
    command = _command(project, assets, frames / FPS)
    output.mkdir(mode=0o700, parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=output) as directory:
        tmp = Path(directory)
        (tmp / "captions.srt").write_text(subtitles, encoding="utf-8")
        with _browser(project, images) as session:
            with subprocess.Popen(command, cwd=tmp, stdin=subprocess.PIPE) as encoder:
                deadline = time.monotonic() + 1800
                try:
                    for frame in range(frames):
                        if time.monotonic() > deadline:
                            raise TimeoutError("Video üretimi zaman aşımına uğradı.")
                        result = session.send("Runtime.evaluate", {
                            "expression": f"void movie.seek({frame}/{FPS})", "timeout": 10000})
                        if "exceptionDetails" in result:
                            raise RuntimeError("Sahne hazırlanamadı.")
                        jpeg = b64decode(session.send("Page.captureScreenshot", {
                            "format": "jpeg", "quality": 94, "optimizeForSpeed": True})["data"])
                        if frame == FPS // 2:
                            (tmp / "poster.jpg").write_bytes(jpeg)
                        encoder.stdin.write(jpeg)
                    encoder.stdin.close()
                    if encoder.wait(timeout=90):
                        raise RuntimeError("Video kodlanamadı.")
                finally:
                    if encoder.poll() is None:
                        encoder.kill()
        for name in ("poster.jpg", "captions.srt", "video.mp4"):
            (tmp / name).replace(output / name)
