"""Satranç vs. Sayı 01 için çevrimdışı kontrol ve dikey video üretimi."""

import argparse
import base64
import hashlib
import html
import json
import os
import re
import statistics
import subprocess
import sys
from array import array
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
READER = ROOT / "web-export/Satranc-Okur-Web.html"
SCORE = ROOT / "media/reel/score/full.flac"
IDS = "kapak giris karlsruhe atfil aronian mugla zebra palavan ilk-adim".split()
FPS, FRAMES = 30, 1323
SECONDS = FRAMES / FPS


def require(ok, message):
    if not ok:
        raise ValueError(message)


def check_score():
    digest = hashlib.sha256(SCORE.read_bytes()).hexdigest()
    require(digest == "dc7b212bea38a1113660d2bffb29e43d50c40603fd45ac501387c9cdaa966b0e",
            "Özgün müzik kaydı değişmiş.")


def reader_data():
    """Okur'un gömülü verilerini oku. HTML içindeki betikleri çalıştırma."""
    source = READER.read_text(encoding="utf-8")
    section = source[source.index('id:"kapak",slug:'):source.index('id:"ia-giris",slug:')]
    entries = {}
    fields = re.compile(
        r"""(?:^|,)(id|slug|cat|title|excerpt|dek|listLabel|author|translator|date):(["'])(.*?)\2(?=,|})"""
    )
    for record in re.split(r"(?<=\}),\{(?=id:)", section):
        item = {}
        for key, _, value in fields.findall(record):
            text = html.unescape(value).replace("_", "").replace("*", "").replace("'", "’")
            for title in ("Zebralar için Satranç", "Chess for Zebras"):
                text = text.replace(f'"{title}"', f'“{title}”')
            item[key] = text
        if item["id"] == "palavan":
            item["note"] = record.split('note:"')[1].split("<br>")[0]
        require(item["id"] not in entries, "Yinelenen içerik.")
        entries[item["id"]] = item

    credits = (HERE / "Satranc-vs-Sayi-01-Kunye.txt").read_text(encoding="utf-8")
    items = json.loads((HERE / "issue.json").read_text(encoding="utf-8"))
    require(set(entries) == set(IDS) and [d["id"] for d in items] == IDS, "İçindekiler değişmiş.")
    for item in items:
        title = item["title"]
        require(entries[item["id"]] == item, f"Okur ile uyuşmuyor — {title}")
        require(all(v in credits for v in [title, item["author"], f'/{item["slug"]}/',
                                           item.get("translator", "")]), f"Künye eksik — {title}")

    fonts = re.findall(r"@font-face\s*\{[^}]+\}", source)
    css = "\n".join(f for f in fonts if "data:font/" in f or "data:application/" in f)
    images = dict(re.findall(
        r'/(?:pieces|images)/([\w-]+)\.(?:jpg|png)":"(data:image/(?:jpeg|png);base64,[^"]+)"',
        source,
    ))
    return items, css, images


def jpeg(page, number):
    data = page.evaluate("t => frame(t).toDataURL('image/jpeg', .964).split(',')[1]", number / FPS)
    return base64.b64decode(data, validate=True)


def test_layout(page):
    times = page.evaluate("TIMES")
    require(len(times) == len(IDS) + 3 and times[0] == 0 and times[-1] == SECONDS,
            "Kurgu süresi değişmiş.")
    for i, (start, stop) in enumerate(zip(times, times[1:])):
        require(stop - start > .6, "Geçiş için yetersiz süre.")
        if i:
            page.evaluate("t => { frame(t) }", start + .16)
        image = jpeg(page, round((start + stop) * FPS / 2))
        require(image.startswith(b"\xff\xd8") and image.endswith(b"\xff\xd9"), "Eksik kare.")
        if 1 <= i <= len(IDS):
            bottom, size = page.evaluate("i => data[i].bound", i)
            require(bottom <= 1510 and size >= 68, f"Dizgiyi kontrol edin — {IDS[i-1]}")
    print("Dokuz başlık, künye, görseller, yazı tipleri, 11 sahne ve 10 geçiş doğrulandı.")


def encode(page, output):
    command = [
        "ffmpeg", "-nostdin", "-v", "error", "-n", "-f", "image2pipe", "-framerate", str(FPS),
        "-c:v", "mjpeg", "-i", "pipe:0", "-ss", "15", "-i", str(SCORE), "-map", "0:v:0",
        "-map", "1:a:0", "-vf",
        "scale=1080:1920:flags=lanczos:in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p",
        "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
        "-c:v", "libx264", "-crf", "16", "-preset", "fast", "-threads", "4", "-maxrate", "10M",
        "-bufsize", "19M", "-g", "60", "-c:a", "aac", "-ar", "48000", "-b:a", "224k",
        "-af", "afade=t=in:d=0.11,afade=t=out:st=43.55:d=0.55", "-t", str(SECONDS),
        "-metadata", "title=Satranç vs. · Sayı 01", "-movflags", "+faststart", str(output),
    ]
    with subprocess.Popen(command, stdin=subprocess.PIPE) as process:
        for i in range(FRAMES):
            process.stdin.write(jpeg(page, i))
            if i % 150 == 0:
                print(f"{i}/{FRAMES}", flush=True)
        process.stdin.close()
        if process.wait():
            raise subprocess.CalledProcessError(process.returncode, command)


def audio(path, start):
    samples = array("f")
    samples.frombytes(subprocess.check_output([
        "ffmpeg", "-v", "error", "-i", str(path), "-ss", str(start), "-t", "44.1",
        "-vn", "-ac", "1", "-ar", "16000", "-f", "f32le", "-",
    ]))
    if sys.byteorder != "little":
        samples.byteswap()
    return samples


def verify(path):
    streams = json.loads(subprocess.check_output([
        "ffprobe", "-v", "error", "-show_streams", "-of", "json", str(path),
    ]))["streams"]
    video, sound = streams
    require(video["codec_name"] == "h264" and (video["width"], video["height"]) == (1080, 1920)
            and int(video["nb_frames"]) == FRAMES and video["avg_frame_rate"] == "30/1"
            and abs(float(video["duration"]) - SECONDS) < .001, "Görüntü biçimi veya süre hatalı.")
    require(sound["codec_name"] == "aac" and sound["channels"] == 2
            and abs(float(sound["duration"]) - SECONDS) < .03, "Ses biçimi veya süre hatalı.")
    subprocess.run(["ffmpeg", "-v", "error", "-xerror", "-threads", "3", "-i", str(path),
                    "-f", "null", "-"], check=True)
    source, mix = audio(SCORE, 15), audio(path, 0)
    end = min(len(source), len(mix)) - 16000
    require(end > 42 * 16000, "Müzik kaydı eksik.")
    correlation = statistics.correlation(source[5000:end], mix[5000:end])
    require(correlation > .97, "Ses ile kaynak müzik uyuşmuyor.")
    print(f"{FRAMES} kare, 1080 × 1920, 30 fps, H.264 ve AAC stereo. Müzik korelasyonu {correlation:.5f}.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="action", required=True)
    commands.add_parser("check", help="Kaynakları ve örnek kareleri denetle")
    commands.add_parser("render", help="Yeni MP4 üret ve doğrula").add_argument("path", type=Path)
    commands.add_parser("verify", help="Mevcut MP4 dosyasını doğrula").add_argument("path", type=Path)
    args = parser.parse_args()
    check_score()
    if args.action == "verify":
        verify(args.path.resolve())
        return
    if args.action == "render":
        require(args.path.suffix.lower() == ".mp4" and not args.path.exists(),
                "Kullanılmayan bir MP4 dosya adı seçin.")

    from playwright.sync_api import sync_playwright

    inputs = reader_data()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"), args=["--disable-gpu"])
        page = browser.new_page(offline=True, viewport={"width": 1080, "height": 1920})
        items, css, images = inputs
        page.add_style_tag(content=css)
        page.add_script_tag(path=HERE / "motion.js")
        page.evaluate("args => setup(...args)", [items, images])
        test_layout(page)
        if args.action == "render":
            encode(page, args.path.resolve())
        browser.close()
    if args.action == "render":
        verify(args.path.resolve())


if __name__ == "__main__":
    main()
