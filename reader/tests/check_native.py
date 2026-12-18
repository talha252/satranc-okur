"""Offline JVM checks. Inputs are an Android-compatible org.json JAR and a local APK."""
import argparse
from hashlib import sha256
import os
from pathlib import Path
from subprocess import run
from tempfile import TemporaryDirectory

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
                                        tests / 'GameArchiveTest.java', tests / 'MasterLookupTest.java',
                                        tests / 'PublicationTest.java', tests / 'MagazineFeedTest.java'])
    check('GameArchiveTest', [feed, args.json_jar])
    check('MasterLookupTest', [feed, args.json_jar])
    check('PublicationTest', [feed, args.json_jar])
    options = ['--live', root / 'web/public', args.live] if args.live else []
    check('MagazineFeedTest', [feed, args.json_jar], *options)
    compile_java(updater, [platform], [app / 'Updates.java', app / 'UpdateRelease.java',
                                      tests / 'UpdateReleaseTest.java'])
    check('UpdateReleaseTest', [updater], args.apk, sha256(args.apk.read_bytes()).hexdigest())
    # Stub Context, preferences and package metadata are isolated from Android packaging.
    compile_java(sim, [updater, platform], sorted((tests / 'sim').rglob('*.java')))
    check('Sim', [sim, updater, platform])
