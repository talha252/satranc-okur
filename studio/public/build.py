"""Build isolated public web and worker trees from explicitly selected files."""
import argparse
from pathlib import Path
import json
import re
import sys

HERE = Path(__file__).resolve().parent
SOURCE = HERE.parent / 'studio'
sys.path.insert(0, str(HERE.parent))
from issue_template import issue01


def build(target):
    target.mkdir(exist_ok=False)
    web, worker = target/'web', target/'worker'

    def put(src, dst):
        if not src.is_file() or src.is_symlink():
            raise RuntimeError(f'Missing local source {src}')
        dst.parent.mkdir(parents=True, exist_ok=True)
        with src.open('rb') as stream, dst.open('xb') as out:
            out.write(stream.read())

    for filename in ['index.html', 'public.js', 'public.css', 'export.js', 'local-projects.js']:
        put(HERE/filename, web/filename)
    for name in ['video-editor.js', 'video-editor.css', 'studio.css']:
        put(SOURCE/'static'/name, web/'static'/name)
    # The trusted Chromium worker never loads the web interface or the team backend.
    put(HERE/'export_api.py', worker/'export_api.py')
    put(SOURCE/'film_export.py', worker/'film_export.py')
    doc = issue01()
    (web/'issue01.json').write_text(json.dumps(doc, ensure_ascii=False), encoding='utf-8')
    images = {s['image'] for s in doc['scenes']} | {'club.jpg'}
    assert all(re.fullmatch(r'[A-Za-z0-9_-]{1,48}\.jpg', n) for n in images)
    for root in [worker, web]:
        for name in ['film.js', 'film.css']:
            put(SOURCE/'static'/name, root/'static'/name)
        for family in ['dm-sans','fraunces']:
            for name in [f'OFL-{family}.txt', f'{family}-latin-standard-normal.woff2',
                         f'{family}-latin-ext-standard-normal.woff2']:
                put(SOURCE/'static/fonts'/name, root/'static/fonts'/name)
        for filename in images | {'full.flac'}:
            put(SOURCE/'assets'/filename, root/'assets'/filename)


if __name__ == '__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output',type=Path)
    build(parser.parse_args().output.resolve())
