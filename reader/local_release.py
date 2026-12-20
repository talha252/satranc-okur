"""Stage one verified Android update locally. This utility never publishes anything."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile


PACKAGE = 'app.satrancvs.okur.akis'
MAX_BYTES = 64 * 1024 * 1024


def build_tools():
    sdk = Path(os.environ.get('ANDROID_HOME') or os.environ.get('ANDROID_SDK_ROOT') or
               Path.home() / 'Android' / 'Sdk')
    return sdk / 'build-tools' / '35.0.0'


def run(tool, *args):
    result = subprocess.run([build_tools() / tool, *args], capture_output=True, text=True)
    if result.returncode:
        raise ValueError(f'{tool} rejected {args[-1].name}')
    return result.stdout


def inspect_apk(apk):
    certs = run('apksigner', 'verify', '--print-certs', apk)
    signers = re.findall(r'^Signer #\d+ certificate SHA-256 digest: ([a-fA-F0-9]{64})$',
                         certs, re.MULTILINE)
    if len(signers) != 1:
        raise ValueError('Expected a single APK signing certificate.')
    manifest = run('aapt', 'dump', 'badging', apk)
    package = re.match(r"package: name='([^']+)' versionCode='([0-9]+)' versionName='([^'\r\n]+)'",
                       manifest)
    if not package or package[1] != PACKAGE:
        raise ValueError(f'Expected {PACKAGE} with Android version information.')
    code, name = int(package[2]), package[3]
    if not 1 <= code <= 2_147_483_647 or not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9_.+-]{0,63}', name):
        raise ValueError('Invalid APK version.')
    return code, name, signers[0].lower()


def snapshot(source, target):
    # Verify the same bytes we hash and hand to the updater.
    if not source.is_file():
        raise ValueError(f'Expected an APK file at {source}')
    digest = hashlib.sha256()
    size = 0
    with source.open('rb') as src, target.open('xb') as dst:
        target.chmod(0o600)
        while chunk := src.read(1024 * 1024):
            size += len(chunk)
            if size > MAX_BYTES:
                raise ValueError('APK exceeds 64 MiB.')
            digest.update(chunk)
            dst.write(chunk)
    if not size:
        raise ValueError('APK is empty.')
    return size, digest.hexdigest()


def stage(apk, out, previous=None):
    if out.exists() or out.is_symlink():
        raise FileExistsError(f'Choose a new staging directory. {out} already exists.')
    out.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=out.parent, prefix='.okur-') as tmp:
        work = Path(tmp)
        candidate = work / 'candidate.apk'
        size, digest = snapshot(apk, candidate)
        code, name, signer = inspect_apk(candidate)
        if previous is not None:
            baseline = work / 'previous.apk'
            snapshot(previous, baseline)
            old_code, _, old_signer = inspect_apk(baseline)
            if signer != old_signer:
                raise ValueError('Signing certificate differs from the previous APK.')
            if code <= old_code:
                raise ValueError('versionCode must increase from the previous APK.')

        # Move the complete pair into place together, without exposing the baseline.
        ready = work / 'ready'
        ready.mkdir(mode=0o700)
        filename = f'Satranc-Okur-Akis-{code}.apk'
        candidate.rename(ready / filename)
        feed = {'packageName': PACKAGE, 'versionCode': code, 'versionName': name,
                'url': filename, 'sha256': digest, 'size': size}
        latest = ready / 'latest.json'
        latest.write_text(json.dumps(feed, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
        latest.chmod(0o600)
        ready.rename(out)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('apk', type=Path, help='Signed Satranç Okur Akış APK')
    parser.add_argument('--out', type=Path, required=True, help='New local staging directory')
    parser.add_argument('--previous', type=Path, help='Check signer and version against this signed APK')
    args = parser.parse_args()
    try:
        stage(args.apk, args.out, args.previous)
    except (ValueError, OSError) as error:
        parser.error(str(error))
    print(f'Staged locally at {args.out / "latest.json"}')


if __name__ == '__main__':
    main()
