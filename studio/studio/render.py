"""Private, offline scene compositor shared by previews and the export worker."""
from functools import lru_cache
from pathlib import Path
import subprocess
import tempfile

from PIL import Image, ImageDraw, ImageFont, ImageOps


SIZES = {"reel": (1080, 1920), "post": (1080, 1350), "x": (1600, 900)}
INK, PAPER, MINT = "#0d1818", "#faf6e9", "#78e0b5"
FPS = 30


@lru_cache(maxsize=96)
def _font(size, family="Serif"):
    return ImageFont.truetype(f"/usr/share/fonts/truetype/dejavu/DejaVu{family}.ttf", size)


def _wrap(text, face, width):
    """Wrap at word boundaries first, including a fallback for long unbroken names."""
    lines, row = [], ""
    for paragraph in text.strip().splitlines():
        for word in paragraph.split():
            candidate = (row + " " + word).strip()
            if face.getlength(candidate) <= width:
                row = candidate
                continue
            if row:
                lines.append(row)
            row = ""
            for ch in word:
                if face.getlength(row + ch) > width:
                    lines.append(row)
                    row = ""
                row += ch
        if row:
            lines.append(row)
            row = ""
    return lines


def _layout(text, width, height, largest):
    for size in range(largest, 19, -3):
        face = _font(size)
        lines = _wrap(text, face, width)
        pitch = round(size * 1.23)
        if lines and len(lines) * pitch <= height:
            # Avoid a lone short word at the end of a multi-line question.
            if len(lines) > 1 and face.getlength(lines[-1]) < width * .32:
                for scale in (.93, .86, .80):
                    alt = _wrap(text, face, width * scale)
                    if len(alt) == len(lines):
                        lines = alt
            return face, pitch, lines
    raise ValueError("Metin bu kareye sığmıyor. Satır sayısını azaltın.")


def _photo(assets, name, size):
    assets = Path(assets).resolve()
    path = (assets / name).resolve()
    if not name or path.parent != assets or name != path.name:
        raise ValueError("Geçersiz görsel adı")
    with Image.open(path) as image:
        if image.width * image.height > 26_000_000:
            raise ValueError("Görsel çok büyük")
        image.draft("RGB", size)
        return ImageOps.fit(ImageOps.exif_transpose(image).convert("RGB"), size,
                            Image.Resampling.LANCZOS, centering=(.50, .40))


def _layers(project, assets, scene_index):
    """Keep the photograph still across the entire shot. Only type fades in."""
    scene = project["scenes"][scene_index]
    kind = project["format"]
    w, h = SIZES[kind]
    wide, reel = kind == "x", kind == "reel"
    edge, top = (84, 166) if reel else (76, 76)
    width = 685 if wide else 858 if reel else 912
    bottom = h - (316 if reel else 106 if wide else 114)
    text = scene["text"].strip() or project["title"].strip()
    title = " ".join(project["title"].split())
    body, pitch, lines = _layout(text, width, 455 if wide else 642 if reel else 515,
                                  78 if wide else 86 if reel else 88)
    start = bottom - len(lines) * pitch
    base = Image.new("RGB", (w, h), INK)
    if wide:
        photo = _photo(assets, scene["image"], (785, h))
        base.paste(photo, (w - photo.width, 0))
        ImageDraw.Draw(base).rectangle((w - photo.width - 6, 0, w - photo.width - 1, h), fill=MINT)
    else:
        cut = min(h, start + 145)
        photo = _photo(assets, scene["image"], (w, cut))
        # An ink wash under the masthead and a gentle falloff into the headline.
        ramp = bytearray()
        for y in range(cut):
            shade = min(.97, .16 + .81 * y / (top + 290), max(0, (cut-y)/(h*.34)))
            ramp.append(round(255 * shade))
        mask = Image.frombytes("L", (1, cut), bytes(ramp)).resize((w, cut))
        base.paste(photo, (0, 0), mask)
    draw = ImageDraw.Draw(base)
    draw.text((edge-5, top), "♞", font=_font(67, "Sans"), anchor="lm", fill=MINT)
    draw.text((edge+64, top), "Satranç Okur", font=_font(38, "Serif-Bold"), anchor="lm", fill=PAPER)
    n = len(project["scenes"])
    if reel and n > 1:
        draw.text((w-98, top), f"{scene_index+1:02}   /   {n:02}",
                  font=_font(26, "SansMono"), anchor="rm", fill=PAPER)
        for j in range(n):
            left = edge + j * width // n
            right = edge + (j + 1) * width // n - 9
            draw.rectangle((left, bottom+39, max(left, right), bottom+43),
                           fill=MINT if j <= scene_index else "#435351")
    frame = base.copy()
    draw = ImageDraw.Draw(frame)
    y = start - 47
    draw.rectangle((edge, y-2, edge+55, y+2), fill=MINT)
    if title.casefold() != " ".join(text.split()).casefold():
        label = title.translate(str.maketrans("iı", "İI")).upper()
        face = _font(24 if wide else 26, "Sans-Bold")
        if face.getlength(label) > width - 77:
            while label and face.getlength(label + "…") > width - 77:
                label = label[:-1]
            label = label.rstrip() + "…"
        draw.text((edge+77, y), label, font=face, fill=MINT, anchor="lm")
    for i, row in enumerate(lines):
        draw.text((edge, start + pitch*i), row, font=body, fill=PAPER)
    return base, frame


def still(project: dict, assets: Path, scene_index: int) -> Image.Image:
    return _layers(project, assets, scene_index)[1]


def _stamp(frame):
    seconds, ms = divmod(round(frame*1000/FPS), 1000)
    return f"{seconds//3600:02}:{seconds//60%60:02}:{seconds%60:02},{ms:03}"


def _movie(project, assets, tmp):
    # Concatenate held frames with short type reveals. ffmpeg repeats the static
    # portions, so the worker only draws seven frames for each scene.
    files, subs, cursor = ["ffconcat version 1.0"], [], 0
    for i, scene in enumerate(project["scenes"]):
        frames = round(float(scene["duration"])*FPS)
        if not FPS <= frames <= 30*FPS:
            raise ValueError("Sahne süresi 1–30 saniye olmalı.")
        base, frame = _layers(project, assets, i)
        for step in range(1 if i else 7, 8):
            name = f"{i}-{step}.jpg"
            img = frame if step == 7 else Image.blend(base, frame, 1 - (1 - step/7)**2)
            img.save(tmp/name, quality=94, subsampling=0)
            count = 1 if step != 7 else frames - (6 if i else 0)
            files.extend([f"file {name}", f"option framerate {FPS}", f"duration {count/FPS:.9f}"])
        if not i:
            (tmp/"poster.jpg").write_bytes((tmp/name).read_bytes())
        text = " ".join(scene["text"].split()) or project["title"].strip()
        subs.append(f"{i+1}\n{_stamp(cursor)} --> {_stamp(cursor+frames)}\n{text}\n\n")
        cursor += frames
    files.extend([f"file {name}", f"option framerate {FPS}"])
    (tmp/"shots.txt").write_text("\n".join(files)+"\n", encoding="utf-8")
    (tmp/"captions.srt").write_text("".join(subs), encoding="utf-8")
    cmd = ["ffmpeg", "-nostdin", "-loglevel", "error", "-filter_threads", "1", "-threads", "1",
           "-f", "concat", "-safe", "0", "-i", "shots.txt"]
    if project.get("music"):
        score = assets/"full.flac"
        if not score.is_file():
            raise ValueError("Müzik kaydı bulunamadı.")
        cmd += ["-stream_loop", "-1", "-i", str(score), "-c:a", "aac", "-b:a", "160k",
                "-af", f"afade=t=in:d=0.22,afade=t=out:st={cursor/FPS-.8}:d=0.8"]
    cmd += ["-t", str(cursor/FPS), "-vf",
            f"scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p,fps={FPS}",
            "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
            "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-threads:v", "1",
            "-movflags", "+faststart", "video.mp4"]
    subprocess.run(cmd, cwd=tmp, timeout=900, check=True)


def render(project: dict, assets: Path, output: Path):
    """Export one revision into its own directory. No publishing or network calls."""
    if project.get("design") == "film":
        if __package__:
            from . import film_export
        else:
            import film_export
        return film_export.render(project, assets, output)
    output = Path(output)
    output.mkdir(exist_ok=True, parents=True)
    with tempfile.TemporaryDirectory(dir=output) as directory:
        tmp = Path(directory)
        names = ["poster.jpg"]
        if project["format"] == "reel":
            _movie(project, Path(assets).resolve(), tmp)
            names += ["captions.srt", "video.mp4"]
        else:
            still(project, assets, 0).save(tmp/"poster.jpg", quality=94, subsampling=0)
        for name in names:
            (tmp/name).replace(output/name)
