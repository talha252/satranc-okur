"""Check archived carousels, narration, subtitles and the original score without network access."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import wave

ROOT = Path(__file__).resolve().parent
REEL = ROOT / 'reel'
EXPECTED = '900734bac354eb7bb182303dbdbae5f15cab1eb5fd0548611a1a2d887c8da8eb'


def check(condition, label):
    if not condition:
        raise ValueError(label)


def milliseconds(timestamp):
    h, m, s = timestamp.replace(',', '.').split(':')
    return round(1000 * (3600 * int(h) + 60 * int(m) + float(s)))


def check_assets():
    for name in ('timman', 'palavan'):
        story = ROOT / name / 'story'
        images = sorted(story.glob('*.jpg'))
        check([p.name[:2] for p in images] == [f'{i:02d}' for i in range(1, 8)], story)
        if name == 'palavan':
            images.append(story / 'Alternatif/01-Tokatliyan.jpg')
            check((story / 'Alternatif/Paylasim-metni.txt').is_file(), 'Alternate caption')
        for p in images:
            check(p.read_bytes()[:2] == b'\xff\xd8', p)
        for f in ('Kaynaklar.txt', 'Paylasim-metni.txt', 'Alternatif-metinler.txt'):
            check((story / f).read_text(encoding='utf-8').strip(), f)

    cues = json.loads((REEL / 'time.json').read_text(encoding='utf-8'))
    captions = (REEL / 'kit/Jan-Timman-TR.srt').read_text(encoding='utf-8-sig').strip().split('\n\n')
    check(len(cues) == len(captions) == 21, 'Expected 21 narration cues')
    last = 0
    for i, (cue, caption) in enumerate(zip(cues, captions)):
        check(cue['f'] == f'wav/{i:02d}.wav' and cue['i'] == i, 'Clip order')
        with wave.open(str(REEL / cue['f']), 'rb') as source:
            check((source.getframerate(), source.getsampwidth(), source.getnchannels()) == (22050, 2, 1), cue['f'])
            duration = source.getnframes() / source.getframerate()
        check(last <= cue['s'] < cue['end'] <= 59.1, 'Cue bounds')
        check(abs(duration - cue['d']) < 0.00001 and abs(cue['s'] + duration - cue['end']) < 0.00001, cue['f'])
        number, times, text = caption.split('\n', 2)
        check(int(number) == i + 1 and text == cue['t'], f'Subtitle {number}')
        start, end = map(milliseconds, times.split(' --> '))
        check(abs(start - 1000 * cue['s']) <= 1 and abs(end - 1000 * cue['end']) <= 1, times)
        last = cue['end']
    print('15 story images, the alternate caption and 21 timed WAV/SRT pairs verified.')


def score(decode):
    # Write a standard 44-byte RIFF header to reproduce the original WAV byte for byte.
    import io
    pcm = subprocess.check_output([
        'ffmpeg', '-nostdin', '-v', 'error', '-i', str(REEL / 'score/full.flac'),
        '-f', 's16le', '-acodec', 'pcm_s16le', '-'
    ])
    raw = io.BytesIO()
    with wave.open(raw, 'wb') as dest:
        dest.setparams((2, 2, 48000, 0, 'NONE', ''))
        dest.writeframes(pcm)
    data = raw.getvalue()
    check(hashlib.sha256(data).hexdigest() == EXPECTED, 'Original WAV hash mismatch')
    print('Original 59.1-second score SHA-256 verified.')
    if decode:
        path = REEL / 'score/full.wav'
        if path.exists():
            check(path.read_bytes() == data, 'Existing full.wav differs. Move it aside before decoding.')
        else:
            with path.open('xb') as out:
                out.write(data)
        print(path)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--decode', action='store_true', help='Recreate the verified original score/full.wav')
    args = parser.parse_args()
    check_assets()
    score(args.decode)
