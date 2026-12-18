"""Combine the rendered picture with each audio master, preserving the source files."""
import json
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parent
OUT = ROOT / 'output'


def verify(path, kinds):
    info = subprocess.check_output([
        'ffprobe', '-v', 'error', '-show_streams', '-of', 'json', str(path)
    ])
    streams = json.loads(info)['streams']
    if sorted(s['codec_type'] for s in streams) != sorted(kinds):
        raise ValueError(f'Unexpected streams in {path}')
    for stream in streams:
        if abs(float(stream['duration']) - 59.1) > .01:
            raise ValueError(f'Expected a full 59.1-second track in {path}')
        if stream['codec_type'] == 'video':
            if (stream['width'], stream['height'], stream['nb_frames']) != (1080, 1920, '1773'):
                raise ValueError(f'Invalid dimensions or frame count in {path}')


def export():
    video = OUT / 'video.mp4'
    verify(video, ['video'])
    for master, suffix, note in [
        ('master.wav', 'TR', 'Yapay Türkçe seslendirme.'),
        ('musicfx.wav', 'Anlaticisiz', 'Müzik ve efektler.'),
    ]:
        audio = ROOT / 'score' / master
        verify(audio, ['audio'])
        path = OUT / f'Jan-Timman-Reel-{suffix}.mp4'
        comment = f'Özel gösterim. {note} Fotoğraflar Anefo / Nationaal Archief. Taşlar Colin M. L. Burnett, CC BY-SA 3.0.'
        subprocess.run([
            'ffmpeg', '-nostdin', '-n', '-loglevel', 'error',
            '-i', str(video), '-i', str(audio), '-map', '0:v:0', '-map', '1:a:0',
            '-c:v', 'copy', '-c:a', 'aac', '-b:a', '240k', '-movflags', '+faststart',
            '-metadata', 'comment=' + comment, str(path)
        ], check=True)
        verify(path, ['video', 'audio'])
        print(path.name, 'verified')


if __name__ == '__main__':
    export()
