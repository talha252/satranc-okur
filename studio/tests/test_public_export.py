"""Anonymous export contract, exercised with disposable inputs and a fake encoder."""
import base64
from io import BytesIO
import json
import os
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
from threading import Event
import time
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
with patch.object(sys, 'path', [str(ROOT / 'public'), str(ROOT / 'studio'), *sys.path]):
    import export_api as api


ORIGIN = 'https://studio.example.org'
PHOTO = '1' * 32 + '.jpg'
SCENE = {'duration': 1, 'image': 'club.jpg', 'text': 'İlk hamle'}
FILM = {'format': 'reel', 'design': 'film', 'aspect': '9:16', 'scenes': [SCENE]}


def encode(project, assets, output):
    output.mkdir()
    (output / 'video.mp4').write_bytes(project['scenes'][0]['text'].encode())
    (output / 'captions.srt').write_text('temporary')
    (output / 'poster.jpg').write_bytes(b'temporary')


class PublicExportTests(unittest.TestCase):
    def setUp(self):
        root = Path(self.enterContext(TemporaryDirectory()))
        self.assets, self.spool = root / 'assets', root / 'spool'
        self.assets.mkdir()
        self.spool.mkdir(mode=0o700)
        (self.spool / ('export-' + 'e' * 32)).mkdir()
        (self.spool / 'unrelated').mkdir()
        for name in ('club.jpg', 'other.jpg', 'issue01-unpublished.jpg', 'full.flac'):
            (self.assets / name).write_bytes(name.encode())
        self.enterContext(patch.dict(os.environ, VIDEO_ORIGIN=ORIGIN,
                                     VIDEO_SPOOL=str(self.spool), VIDEO_ASSETS=str(self.assets)))
        self.renderer = self.enterContext(patch.object(api, 'render', side_effect=encode))
        self.client = self.enterContext(TestClient(api.app, base_url=ORIGIN,
            headers={'Origin': ORIGIN, 'X-Video-Studio': '1'}))
        self.exports = api.app.state.exports

    def submit(self, doc=FILM, images=None, code=202, **kwargs):
        result = self.client.post('/export/new', json={'project':doc, 'images':images or {}}, **kwargs)
        self.assertEqual(result.status_code, code, result.text)
        self.assertIn('no-store', result.headers['cache-control'])
        if code == 202:
            self.assertEqual(result.json()['state'], 'queued')
            return {'token':result.json()['token']}

    def wait(self, ticket, expected='ready'):
        for _ in range(100):
            state = self.client.post('/export/status', json=ticket).json()['state']
            if state == expected:
                return
            time.sleep(.005)
        self.fail('Timed out waiting for worker')

    def test_scope_and_request_guards(self):
        for path in ('/', '/api/home', '/api/video-template', '/openapi.json', '/docs'):
            self.assertEqual(self.client.get(path).status_code, 404)
        for path in ('/export/new', '/export/status', '/export/file'):
            self.assertEqual(self.client.get(path).status_code, 405)
            for headers in ({'Origin':'https://other.example'}, {'X-Video-Studio':'0'}):
                self.assertEqual(self.client.post(path, json={}, headers=headers).status_code, 403)
            self.assertEqual(self.client.post(path, content='invalid').status_code, 415)
            self.assertEqual(self.client.post(path, json={}, headers={'Content-Length':'99999999'}).status_code, 413)
        self.assertFalse(self.renderer.called)

    def test_invalid_documents_and_images_never_reach_worker(self):
        for scene in ({'image':'../club.jpg'}, {'image':'other.jpg'}, {'text':' '},
                      {'image':'issue01-unpublished.jpg'}, {'duration':0}, {'duration':31},
                      {'image':'https://example.org/img.jpg'}, {'layout':'html'}, {'text':'x'*201},
                      {'duration':'5'}, {'color':'url(x)'}, {'x':-1}, {'fx':101}, {'image':PHOTO}):
            self.submit(dict(FILM, scenes=[dict(SCENE, **scene)]), code=400)
        for doc in ({'title':'notNeeded'}, {'volume':101}, {'aspect':'5:4'}, {'format':'post'},
                    {'scenes':[SCENE]*26}, {'scenes':[dict(SCENE,duration=30)]*7}):
            self.submit(dict(FILM, **doc), code=400)
        self.submit(images={'club.jpg':'dummy'}, code=400)
        self.submit(dict(FILM,scenes=[dict(SCENE,image=PHOTO)]), images={PHOTO:'bad JPEG'}, code=400)
        raw = json.dumps({'project':dict(FILM, musicStart=float('nan'))})
        self.assertEqual(self.client.post('/export/new', content=raw,
                         headers={'Content-Type':'application/json'}).status_code, 400)
        self.assertFalse(self.renderer.called)
        self.assertFalse(self.exports.accepted)
        self.assertEqual([f.name for f in self.spool.iterdir()], ['unrelated'])

    def test_job_media_is_scoped_and_scrubbed_then_expires(self):
        image = BytesIO()
        Image.new('RGB', (30, 40), 'blue').save(image, 'JPEG', comment=b'private-label')
        self.assertIn(b'private-label', image.getvalue())
        evidence = {}

        def inspect(project, assets, output):
            evidence.update({p.name:p.read_bytes() for p in assets.iterdir()})
            encode(project, assets, output)

        self.renderer.side_effect = inspect
        body = dict(FILM, music=True, scenes=[SCENE, dict(SCENE, image=PHOTO)])
        ticket = self.submit(body, {PHOTO:base64.b64encode(image.getvalue()).decode()})
        self.wait(ticket)
        job = self.exports.jobs[ticket['token']]
        self.assertEqual(set(evidence), {'club.jpg', 'full.flac', PHOTO})
        self.assertNotIn(b'private-label', evidence[PHOTO])
        self.assertEqual([p.name for p in job.folder.rglob('*') if p.is_file()], ['video.mp4'])
        self.assertIsNone(job.project)
        reply = self.client.post('/export/file', json=ticket)
        self.assertEqual(reply.content, SCENE['text'].encode())
        self.assertEqual(reply.headers['content-type'], 'video/mp4')
        self.assertIn('attachment', reply.headers['content-disposition'])
        for path in ('/export/status', '/export/file'):
            self.assertEqual(self.client.post(path, json={'token':'x'*43}).status_code, 404)
            self.assertEqual(self.client.post(path, json={'token':'x'}).status_code, 400)
        with patch.object(api, 'monotonic', return_value=job.expires + 1):
            self.assertEqual(self.client.post('/export/file', json=ticket).status_code, 404)
            self.exports.sweep()
            self.assertFalse(job.folder.exists())

    def test_queue_backpressure_one_running_and_two_waiting(self):
        blocked = Event()
        self.addCleanup(blocked.set)

        def hold(*args):
            blocked.wait(5)
            encode(*args)

        self.renderer.side_effect = hold
        first = self.submit()
        self.wait(first, 'running')
        second = self.submit(dict(FILM, scenes=[dict(SCENE, text='İkinci')]))
        third = self.submit()
        self.submit(code=429)
        self.assertEqual(self.renderer.call_count, 1)
        self.assertEqual(self.client.post('/export/file', json=first).status_code, 409)
        self.assertEqual(self.client.post('/export/status', json=second).json()['state'], 'queued')
        blocked.set()
        self.wait(third)
        self.assertEqual(self.client.post('/export/file', json=first).content, SCENE['text'].encode())
        self.assertEqual(self.client.post('/export/file', json=second).content, 'İkinci'.encode())

    def test_accepted_request_quota_and_result_cap(self):
        for ip in ('192.0.2.1', '192.0.2.2'):
            headers = {'X-Video-IP':ip}
            for _ in range(4):
                self.wait(self.submit(headers=headers))
            self.submit(code=429, headers=headers)
        self.submit(code=429, headers={'X-Video-IP':'192.0.2.3'})
        with patch.object(api, 'monotonic', return_value=time.monotonic()+3601):
            self.wait(self.submit(headers={'X-Video-IP':'192.0.2.1'}))
            self.assertEqual(len(self.exports.jobs), 1)

    def test_failed_encoder_exposes_neither_media_nor_error_details(self):
        self.renderer.side_effect = RuntimeError('internal material')
        first = self.submit()
        self.wait(first, 'error')
        self.assertEqual(self.client.post('/export/status',json=first).json(), {'state':'error'})
        self.assertEqual(self.client.post('/export/file',json=first).status_code, 409)
        self.assertFalse(self.exports.jobs[first['token']].folder.exists())
        self.renderer.side_effect = encode
        self.wait(self.submit())


if __name__ == '__main__':
    unittest.main()
