"""Run with python3 -B tests/test_release.py from the reader directory."""
import hashlib
import json
from pathlib import Path
import stat
import sys
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import local_release as release


DOWNLOADS = ROOT.parent / 'downloads'
OLD = DOWNLOADS / 'Satranc-Okur-0.8.0-Public.apk'
PREVIOUS = DOWNLOADS / 'Satranc-Okur-Akis-0.9.0.apk'
NEW = DOWNLOADS / 'Satranc-Okur-Akis-0.9.1.apk'
CERT = 'Signer #1 certificate SHA-256 digest: ' + 'ab' * 32 + '\n'
BADGE = "package: name='app.satrancvs.okur.akis' versionCode='13' versionName='0.9.1'\n"


class ReleaseTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.out = self.root / 'stage'
        self.apk = self.root / 'test.apk'
        self.apk.write_bytes(b'test bytes')

    def assert_feed(self, source):
        feed = json.loads((self.out / 'latest.json').read_text(encoding='utf-8'))
        self.assertEqual(feed, {
            'packageName': 'app.satrancvs.okur.akis', 'versionCode': 13, 'versionName': '0.9.1',
            'url': 'Satranc-Okur-Akis-13.apk', 'size': source.stat().st_size,
            'sha256': hashlib.sha256(source.read_bytes()).hexdigest(),
        })
        self.assertEqual({p.name for p in self.out.iterdir()}, {'latest.json', feed['url']})
        self.assertEqual((self.out / feed['url']).read_bytes(), source.read_bytes())
        self.assertEqual(stat.S_IMODE(self.out.stat().st_mode), 0o700)
        for path in self.out.iterdir():
            self.assertEqual(stat.S_IMODE(path.stat().st_mode), 0o600)

    def test_first_release_and_no_overwrite(self):
        with patch.object(release, 'run', side_effect=[CERT, BADGE]):
            release.stage(self.apk, self.out)
        with self.assertRaises(FileExistsError):
            release.stage(self.apk, self.out)
        self.assert_feed(self.apk)

    def test_rejected_metadata_or_signer(self):
        cases = [
            ([CERT, BADGE.replace('app.satrancvs.okur.akis', 'org.example')], 'Expected app'),
            ([CERT, BADGE.replace("Code='13'", "Code='0'")], 'Invalid APK version'),
            ([CERT, BADGE.replace('0.9.1', 'release 2')], 'Invalid APK version'),
            (['', BADGE], 'single APK'),
            ([CERT + CERT.replace('#1', '#2'), BADGE], 'single APK'),
            ([CERT, BADGE, CERT.replace('ab', '01'), BADGE.replace("Code='13'", "Code='1'")],
             'Signing certificate differs'),
        ]
        for output, message in cases:
            with self.subTest(message=message), patch.object(release, 'run', side_effect=output):
                with self.assertRaisesRegex(ValueError, message):
                    release.stage(self.apk, self.out, self.apk)
                self.assertEqual(list(self.root.iterdir()), [self.apk])

    def test_size_limit(self):
        with patch.object(release, 'MAX_BYTES', self.apk.stat().st_size - 1):
            with self.assertRaisesRegex(ValueError, 'exceeds'):
                release.stage(self.apk, self.out)
        self.assertFalse(self.out.exists())
        self.apk.write_bytes(b'')
        with self.assertRaisesRegex(ValueError, 'empty'):
            release.stage(self.apk, self.out)
        self.assertFalse(self.out.exists())

    @unittest.skipUnless(OLD.is_file() and NEW.is_file() and (release.build_tools() / 'apksigner').is_file(),
                         'Needs both signed reader packages and Android Build Tools 35.0.0')
    def test_isolated_release(self):
        release.stage(NEW, self.out, PREVIOUS)
        self.assert_feed(NEW)
        for candidate, error in ((OLD, 'Expected app'), (NEW, 'versionCode must increase')):
            with self.assertRaisesRegex(ValueError, error):
                release.stage(candidate, self.root / 'rejected', NEW)
            self.assertFalse((self.root / 'rejected').exists())
        data = bytearray(NEW.read_bytes())
        data[1000] ^= 1
        self.apk.write_bytes(data)
        with self.assertRaisesRegex(ValueError, 'apksigner rejected'):
            release.stage(self.apk, self.root / 'tampered')
        self.assertFalse((self.root / 'tampered').exists())


if __name__ == '__main__':
    unittest.main()
