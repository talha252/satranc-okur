"""Offline JVM checks. Inputs are an Android-compatible org.json JAR and a local APK."""
import argparse
from hashlib import sha256
from io import BytesIO
import os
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
    feed, updater, sim = out / 'magazine', out / 'updates', out / 'sim'
    compile_java(feed, [args.json_jar], [app / 'Publication.java', app / 'MagazineFeed.java',
                                        app / 'GameArchive.java', app / 'MasterLookup.java',
                                        app / 'OkurDatabase.java', tests / 'OkurDatabaseTest.java',
                                        tests / 'GameArchiveTest.java', tests / 'MasterLookupTest.java',
                                        tests / 'PublicationTest.java', tests / 'MagazineFeedTest.java'])
    check('GameArchiveTest', [feed, args.json_jar])
    check('MasterLookupTest', [feed, args.json_jar])
    check('OkurDatabaseTest', [feed, args.json_jar])
    check('PublicationTest', [feed, args.json_jar])
    options = ['--live', root / 'web/public', args.live] if args.live else []
    check('MagazineFeedTest', [feed, args.json_jar], *options)
    check_paper_sample()
    compile_java(updater, [platform], [app / 'PageFeedback.java', tests / 'PageFeedbackTest.java',
                                      app / 'Updates.java', app / 'UpdateRelease.java',
                                      app / 'PrivateFeed.java', tests / 'LiveUpdateCheck.java',
                                      tests / 'UpdateReleaseTest.java'])
    check('PageFeedbackTest', [updater, platform])
    check('UpdateReleaseTest', [updater], args.apk, sha256(args.apk.read_bytes()).hexdigest())
    # Stub Context, preferences and package metadata are isolated from Android packaging.
    compile_java(sim, [updater, platform], sorted((tests / 'sim').rglob('*.java')))
    check('Sim', [sim, updater, platform])
