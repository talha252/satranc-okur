"""Build Satranç Okur with the Android SDK and JDK. No Gradle or network at packaging time."""
from pathlib import Path
import argparse
import hashlib
import os
import secrets
import re
import subprocess
import tempfile
import zipfile
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parent
APP = ROOT / 'android'
WEB = ROOT / 'web'
manifest = ET.parse(APP / 'AndroidManifest.xml').getroot()
namespace = '{http://schemas.android.com/apk/res/android}'
version = manifest.attrib[namespace + 'versionName']
code = int(manifest.attrib[namespace + 'versionCode'])
parser = argparse.ArgumentParser()
parser.add_argument('--web-built', action='store_true', help='Package an existing web/dist')
parser.add_argument('--out', type=Path, default=ROOT / f'Satranc-Okur-Akis-{version}.apk')
args = parser.parse_args()
output = args.out.resolve()
sdk = Path(os.environ.get('ANDROID_HOME') or os.environ.get('ANDROID_SDK_ROOT') or
           Path.home() / 'Android' / 'Sdk')
tools = sdk / 'build-tools' / '35.0.0'
android = sdk / 'platforms/android-35/android.jar'
if not android.is_file() or not (tools / 'aapt2').is_file():
    raise SystemExit('Set ANDROID_HOME to an SDK with platform 35 and Build Tools 35.0.0.')
if not args.web_built:
    subprocess.run(['pnpm','run','build'],cwd=WEB,check=True)
dist = WEB / 'dist'
if not (dist / 'index.html').is_file():
    raise SystemExit('Build web/dist first.')
output.parent.mkdir(exist_ok=True, parents=True)
env = os.environ.copy()
env['PATH'] = str(tools) + os.pathsep + env['PATH']
env['ANDROID_HOME'] = str(sdk)
alias = env.get('READER_ALIAS','okur')
if 'READER_KEYSTORE' in env:
    key = Path(env['READER_KEYSTORE']).expanduser().resolve()
    if not key.is_file() or not env.get('READER_PASS'):
        raise SystemExit('Provide an existing PKCS12 keystore and set READER_PASS.')
else:
    # For local test builds, create one personal identity outside the source tree.
    # Reuse the same key on later builds. Production maintainers supply their own.
    keys = Path.home() / '.local' / 'share' / 'satranc-okur-akis'
    keys.mkdir(exist_ok=True, parents=True, mode=0o700)
    key = keys / 'reader.p12'
    pwd = keys / 'password'
    if key.exists() and not pwd.is_file():
        raise SystemExit('Original local signing password missing.')
    if not pwd.exists():
        with pwd.open('x') as f:
            os.chmod(pwd,0o600)
            f.write(secrets.token_urlsafe(40))
    env['READER_PASS'] = pwd.read_text().strip()
    if not key.exists():
        subprocess.run(['keytool','-genkeypair','-keystore',str(key),'-storetype','PKCS12',
                        '-alias',alias,'-storepass:env','READER_PASS','-keyalg','RSA','-keysize','3072',
                        '-validity','10000','-dname','CN=Satranc Okur Akis Personal Build'],check=True,env=env)
        os.chmod(key,0o600)

with tempfile.TemporaryDirectory(prefix='okur-') as work:
    tmp = Path(work)
    def run(*cmd, capture=False):
        return subprocess.run(list(map(str,cmd)),cwd=tmp,env=env,check=True,
                              text=True,stdout=subprocess.PIPE if capture else None).stdout
    for d in ('gen','classes','dex'):
        (tmp / d).mkdir()
    run('aapt2','compile','--dir',APP/'res','-o','res.zip')
    # Android uses the Akış application ID. Keep R in the Java sources' namespace.
    run('aapt2','link','-o','unsigned.apk','--manifest',APP/'AndroidManifest.xml','--java','gen',
        '--custom-package','app.satrancvs.okur',
        '-I',android,'-A',dist,'--min-sdk-version','26','--target-sdk-version','35','res.zip')
    # The public reader syncs the magazine. It has no bridge to external game providers.
    # Keep the standalone PGN and explorer adapters available for their JVM tests.
    providers = {'GameArchive.java', 'MasterLookup.java'}
    java_files = sorted(p for p in (APP/'src').rglob('*.java') if p.name not in providers)
    java_files.extend(sorted((tmp/'gen').rglob('*.java')))
    cp = str(android) + os.pathsep + str(tools/'core-lambda-stubs.jar')
    run('java','-m','jdk.compiler/com.sun.tools.javac.Main','-encoding','UTF-8','-source','8',
        '-target','8','-Xlint:-options','-bootclasspath',cp,'-d','classes',*java_files)
    run('java','-m','jdk.jartool/sun.tools.jar.Main','cf','input.jar','-C','classes','.')
    run('d8','--lib',android,'--min-api','26','--output','dex','input.jar')
    with zipfile.ZipFile(tmp/'unsigned.apk','a',compression=zipfile.ZIP_DEFLATED) as z:
        for file in (tmp/'dex').glob('classes*.dex'):
            z.write(file,file.name)
    run('zipalign','-f','4','unsigned.apk','aligned.apk')
    run('apksigner','sign','--ks',key,'--ks-key-alias',alias,'--ks-pass','env:READER_PASS',
        '--v4-signing-enabled','false','--out','signed.apk','aligned.apk')
    run('apksigner','verify','--verbose','signed.apk')
    run('zipalign','-c','4','signed.apk')
    info = run('aapt','dump','badging','signed.apk',capture=True)
    assert "package: name='app.satrancvs.okur.akis'" in info and "launchable-activity: name='app.satrancvs.okur.MainActivity'" in info
    assert "application-label:'Satranç Okur Akış'" in info
    allowed = {'android.permission.' + name for name in
               ('INTERNET','ACCESS_NETWORK_STATE','RECEIVE_BOOT_COMPLETED')}
    assert set(re.findall(r"uses-permission: name='([^']+)'", info)) == allowed
    assert f"versionCode='{code}'" in info and f"versionName='{version}'" in info
    print('\n'.join(info.splitlines()[:7]))
    with zipfile.ZipFile(tmp/'signed.apk') as z:
        assert not z.testzip() and 'classes.dex' in z.namelist()
        files = [p for p in dist.rglob('*') if p.is_file()]
        for p in files:
            assert z.read('assets/'+p.relative_to(dist).as_posix()) == p.read_bytes(), p
        print(f'Compared {len(files)} assets with web/dist, all matched.')
    output.write_bytes((tmp/'signed.apk').read_bytes())
    print(output.name,output.stat().st_size,'bytes • SHA-256',hashlib.sha256(output.read_bytes()).hexdigest())
