"""Check pre-export playback and private, time-bound feedback using local data only."""
import io
import os
import secrets
import tempfile

from PIL import Image, ImageChops, ImageStat
from playwright.sync_api import expect, sync_playwright

from workspace_flow import click, fits, server, sign_in


def run():
    owner = secrets.token_hex(18)
    with (tempfile.TemporaryDirectory() as data, server('admin', data, owner) as admin,
          server('review', data, owner) as public, sync_playwright() as pw):
        api = pw.request.new_context(base_url=admin, extra_http_headers={
            'Tailscale-User-Login':owner, 'Origin':admin, 'X-Studio':'1'})
        account = api.post('/api/users', data={'action':'create', 'name':'review.test'}).json()
        reviewer = api.get('/api/home').json()['users'][0]['id']
        template = api.get('/api/video-template').json()
        assert len(template['scenes']) == 11
        project = api.post('/api/save', data=template).json()
        share = dict(action='review', assigned=[reviewer], id=project['id'], version=project['version'])
        assert api.post('/api/action', data=share).ok
        browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'))
        page = browser.new_page(viewport={'width':390, 'height':844}, is_mobile=True, has_touch=True)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.set_default_timeout(15000)
        sign_in(page, public, account['name'], account['password'])
        page.locator('.tile').first.click()
        play = page.locator('.fr-play')
        expect(play).to_be_enabled(timeout=15000)
        assert not page.locator('[data-do="phase:render"]').count()
        fits(page)
        play.click()
        expect(page.locator('.film-review input')).not_to_have_value('0')
        play.click()
        page.locator('.fr-next').click()
        expect(page.locator('.fr-scene')).to_have_text('Sahne 2 / 11')
        page.locator('.fr-prev').click()
        expect(page.locator('.fr-scene')).to_have_text('Sahne 1 / 11')
        page.locator('.film-review input').evaluate("""el => {
            el.value = 4.25
            el.dispatchEvent(new Event('input'))
        }""")
        still = page.locator('.fr-screen').screenshot()
        click(page, 'mark')
        page.locator('#notetext').fill('Başlığı okumak için bir saniye daha gerekli.')
        page.locator('#sendnote').click()
        page.wait_for_selector('.annotator', state='hidden')
        note = api.get('/api/home').json()['notes'][0]
        assert note['project'] == project['id'] and note['version'] == project['version']
        assert note['route'].startswith('Sahne 2 ') and note['frame'] == 4.25
        screenshot = api.get('/api/notes/' + note['id']).body()
        native = Image.open(io.BytesIO(still)).convert('RGB')
        attached = Image.open(io.BytesIO(screenshot)).convert('RGB')
        difference = ImageChops.difference(native, attached.resize(native.size))
        assert max(ImageStat.Stat(difference).mean) < 11
        play.click()
        click(page, 'nav:home')
        page.wait_for_selector('.ws-stats')
        assert not page.locator('.film-review').count()
        assert not errors, errors
        browser.close()
        api.dispose()
        print('VIDEO REVIEW PASS')


if __name__ == '__main__':
    run()
