"""Offline JVM checks. Inputs are an Android-compatible org.json JAR and a local APK."""
import argparse
from io import BytesIO
import os
import re
from pathlib import Path
from struct import iter_unpack
from subprocess import run
from tempfile import TemporaryDirectory
import wave
from zipfile import ZIP_STORED, ZipFile

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('json_jar', type=Path)
parser.add_argument('apk', type=Path)
parser.add_argument('--live', type=Path, help='Optional new directory for a live public content snapshot')
args = parser.parse_args()
sdk = Path(os.environ['ANDROID_HOME'])
platform = sdk / 'platforms/android-35/android.jar'
tests = Path(__file__).resolve().parent
root = tests.parent
app = root / 'android/src/app/satrancvs/okur'
package = 'app.satrancvs.okur.'


def check_public_apk():
    # Validate the packaged bytes, not just the current Java source.
    aapt = sdk / 'build-tools/35.0.0/aapt'
    badge = run([aapt, 'dump', 'badging', args.apk], check=True, text=True,
                capture_output=True).stdout
    assert "package: name='app.satrancvs.okur.akis' versionCode='12' versionName='0.9.0'" in badge
    assert "application-label:'Satranç Okur Akış'" in badge
    assert "launchable-activity: name='app.satrancvs.okur.MainActivity'" in badge
    assert set(re.findall(r"uses-permission: name='([^']+)'", badge)) == {
        'android.permission.INTERNET',
        'android.permission.ACCESS_NETWORK_STATE',
        'android.permission.RECEIVE_BOOT_COMPLETED',
    }
    with ZipFile(args.apk) as apk:
        dex = b'\0'.join(apk.read(name) for name in apk.namelist() if name.endswith('.dex'))
        assert set(re.findall(rb'https?://([a-zA-Z0-9.:-]+)', dex)) == {
            b'appassets.androidplatform.net', b'api.github.com',
            b'raw.githubusercontent.com', b'satrancvs.com',
        }
        assert b'satrancokur://sync' in dex
        for cls in (b'MainActivity', b'ReaderJob'):
            assert b'Lapp/satrancvs/okur/' + cls + b';' in dex
        for old in (b'apk_updates', b'PrivateFeed;', b'OkurDatabase;', b'PackageInstaller;',
                    b'ArchiveRequests;', b'UpdateRelease;', b'Updates;', b'GameArchive;', b'MasterLookup;'):
            assert old not in dex, old
        for name in apk.namelist():
            assert not name.lower().endswith(('.apk', '.p12', '.jks', '.pem', '.keystore', '.mp4')), name
            if name.endswith(('.dex', '.json', '.js', '.html', '.css', '.xml', '.txt')):
                data = apk.read(name).lower()
                assert not re.search(rb'\.ts\.net\b|(?:^|\D)100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.\d+\.\d+\b', data), name
                assert b'satrancokur://install' not in data, name
    print('Public Android permissions, hosts, version and package contents passed')


def check_paper_sample():
    # Android SoundPool opens the resource by descriptor, so it cannot be deflated.
    with ZipFile(args.apk) as apk:
        entry = apk.getinfo('res/raw/page_turn.wav')
        assert entry.compress_type == ZIP_STORED
        raw = apk.read(entry)
    assert raw == (root / 'android/res/raw/page_turn.wav').read_bytes()
    with wave.open(BytesIO(raw)) as sound:
        assert sound.getsampwidth() == 2 and sound.getnchannels() == 1
        assert 0.12 < sound.getnframes() / sound.getframerate() < 0.4
        pcm = [value for value, in iter_unpack('<h', sound.readframes(sound.getnframes()))]
        assert pcm[0] == pcm[-1] == 0 and 1000 < max(map(abs, pcm)) < 30000
    print('Paper sample packaging, duration, peak and fades passed')


def compile_java(target, dependencies, sources):
    target.mkdir()
    run(['java', '-m', 'jdk.compiler/com.sun.tools.javac.Main', '-encoding', 'UTF-8',
         '-cp', os.pathsep.join(map(str, dependencies)), '-d', target, *sources], check=True)


def check(name, dependencies, *params):
    run(['java', '-cp', os.pathsep.join(map(str, dependencies)), package + name, *params], check=True)


with TemporaryDirectory() as tmp:
    out = Path(tmp)
    check_public_apk()
    feed, feedback = out / 'magazine', out / 'feedback'
    compile_java(feed, [args.json_jar], [app / 'Publication.java', app / 'MagazineFeed.java',
                                        app / 'GameArchive.java', app / 'MasterLookup.java',
                                        tests / 'GameArchiveTest.java', tests / 'MasterLookupTest.java',
                                        tests / 'PublicationTest.java', tests / 'MagazineFeedTest.java'])
    check('GameArchiveTest', [feed, args.json_jar])
    check('MasterLookupTest', [feed, args.json_jar])
    check('PublicationTest', [feed, args.json_jar])
    options = ['--live', root / 'web/public', args.live] if args.live else []
    check('MagazineFeedTest', [feed, args.json_jar], *options)
    check_paper_sample()
    compile_java(feedback, [platform], [app / 'PageFeedback.java', tests / 'PageFeedbackTest.java'])
    check('PageFeedbackTest', [feedback, platform])
