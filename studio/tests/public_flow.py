"""Verify the account-free editor against an isolated, real local export service."""
from pathlib import Path
import os
import sys
import socket
import json
import tempfile
import subprocess
from threading import Thread
from urllib.parse import urlsplit

import uvicorn
from fastapi.staticfiles import StaticFiles
from playwright.sync_api import sync_playwright, expect

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'public'))
from build import build


def run():
    with tempfile.TemporaryDirectory() as folder, socket.socket() as sock, sync_playwright() as pw:
        out=Path(folder)/'bundle'
        build(out)
        web=out/'web'
        assert not any(p.name in {'studio.js','app.py','reader.html','studio.sqlite','seed.json'}
                       or p.suffix=='.py' for p in web.rglob('*'))
        sock.bind(('127.0.0.1',0))
        origin=f'http://127.0.0.1:{sock.getsockname()[1]}'
        os.environ.update(VIDEO_ORIGIN=origin,VIDEO_ASSETS=str(out/'worker/assets'),
                          VIDEO_SPOOL=str(out/'spool'))
        sys.path.insert(0,str(out/'worker'))
        import export_api
        export_api.app.mount('/',StaticFiles(directory=web,html=True))
        srv=uvicorn.Server(uvicorn.Config(export_api.app,log_level='warning',access_log=False))
        thread=Thread(target=srv.run,kwargs={'sockets':[sock]},daemon=True)
        thread.start()
        browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'))
        try:
            phone=browser.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
            errors,requests=[],[]
            phone.on('pageerror',lambda e:errors.append(str(e)))
            phone.on('request',lambda r: requests.append((r.method,urlsplit(r.url).path)))
            phone.set_default_timeout(14000)
            def ready(page,n):
                expect(page.locator('#ve-strip button')).to_have_count(n)
                expect(page.locator('#ve-load')).to_be_hidden()
                assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
            def tap(selector):
                phone.locator(selector).first.tap()
            def save():
                tap('[data-v=save]')
                expect(phone.locator('dialog h2')).to_have_text('Bu tarayıcıya kaydedildi')
                tap('[data-v=continue]')
            phone.goto(origin); ready(phone,11)
            tap('[data-v=exercise]');tap('[data-v=plus]')
            expect(phone.locator('[data-key=duration]')).to_have_value('4.32')
            phone.fill('#ve-title','Kişisel taslak')
            save()
            phone.fill('[data-key=text]','Yeni sürüm')
            save()
            tap('[data-v=history]')
            expect(phone.locator('[data-restore]')).to_have_count(1)
            tap('[data-close]')
            phone.reload();ready(phone,11)
            tap('#your-projects'); tap('[data-open]');ready(phone,11)
            tap('[data-v=pick][data-value="2"]')
            expect(phone.locator('[data-key=text]')).to_have_value('Yeni sürüm')
            other=browser.new_page(viewport={'width':320,'height':640})
            other.goto(origin);ready(other,11)
            other.click('#your-projects')
            expect(other.locator('dialog')).to_contain_text('Henüz bir taslak')
            assert not other.locator('[data-open]').count()
            other.close()
            tap('#start-blank');ready(phone,1)
            phone.fill('[data-key=text]','Bir saniyelik deneme')
            phone.fill('[data-key=duration]','1')
            phone.locator('[data-key=duration]').blur()
            tap('[data-v=image]')
            with phone.expect_file_chooser() as chooser:
                tap('[data-v=upload]')
            chooser.value.set_files(str(web/'assets/issue01-at-fil.jpg'))
            expect(phone.locator('dialog')).not_to_be_visible()
            ready(phone,1)
            tap('[data-v=tab][data-value=more]')
            phone.fill('[data-key=credits]','KİŞİSEL NOT')
            save()
            tap('[data-v=export]');tap('[data-close]')
            assert not any(method=='POST' or path.startswith('/api/') for method,path in requests)
            tap('[data-v=export]')
            with phone.expect_request('**/export/new') as request:
                tap('#send-export')
            payload=request.value.post_data_json
            assert 'KİŞİSEL NOT' not in str(payload) and len(payload['images'])==1
            assert set(payload['project'])=={'design','format','aspect','music','volume','musicStart','scenes'}
            expect(phone.locator('#get-video')).to_be_visible(timeout=120000)
            with phone.expect_download() as event:tap('#get-video')
            target=out/'demo.mp4'
            event.value.save_as(target)
            streams=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams','-of','json',target]))['streams']
            assert streams[0]['codec_name']=='h264' and int(streams[0]['nb_frames'])==30
            assert not errors,errors
            print('PUBLIC VIDEO PASS · local versions, isolated browsers, explicit export, MP4')
        finally:
            browser.close()
            srv.should_exit=True
            thread.join(12)


if __name__=='__main__':
    run()
