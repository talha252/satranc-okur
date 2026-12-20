"""Offline browser regression for the embedded reviewer reader, with no live server."""
from pathlib import Path
import base64
import io
import os
import re

from PIL import Image, ImageChops, ImageStat
from playwright.sync_api import sync_playwright, expect

studio = Path(__file__).resolve().parents[1] / 'studio'
reader = studio / 'private/reader.html'
origin = 'https://review.test/'
csp_script = re.search("'sha256-[^']+'", reader.read_text()[:1200])[0]
pol = re.search(r'^CSP\s*=\s*"([^"]+)"', (studio/'app.py').read_text(), re.MULTILINE)[1]
assert csp_script in pol
h2c = next((studio/'static').glob('html2canvas*.js'))
out = studio.parent/'tmp'/'capture'

def route(request):
    path = request.request.url[len(origin):]
    if not path:
        return request.fulfill(content_type='text/html', headers={'Content-Security-Policy':pol}, body=(
            '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
            '<script src="/html2canvas.js"></script><script src="/capture.js"></script></head>'
            '<body style="margin:0"><iframe style="width:100%;height:100dvh;border:0"></iframe></body></html>'))
    assets = {'reader':reader, 'html2canvas.js':h2c, 'capture.js':studio/'static/capture.js'}
    if path in assets:
        return request.fulfill(path=assets[path])
    return request.abort()

def compare(page, name):
    page.wait_for_timeout(800)
    iframe = page.locator('iframe').first
    native = Image.open(io.BytesIO(iframe.screenshot())).convert('RGB')
    result = page.evaluate("""async () => {
        const {canvas, route, title} = await captureReader(document.querySelector('iframe'));
        return [route, title, canvas.toDataURL()];
    }""")
    snap = Image.open(io.BytesIO(base64.b64decode(result[2].split(',')[1]))).convert('RGB')
    a = ImageStat.Stat(ImageChops.difference(native.resize(snap.size), snap)).mean
    print(name, native.size, snap.size, result[:2], a, flush=True)
    assert 0 < snap.width <= 1440 and 0 < snap.height <= 1920
    img = Image.new('RGB',(native.width*2,native.height))
    img.paste(native); img.paste(snap.resize(native.size),(native.width,0))
    img.thumbnail((720,900)); img.save(out/(name+'.png'))
    return result[:2], sum(a)/3

def main(browser):
    page=browser.new_page(device_scale_factor=float(os.getenv('SCREEN_SCALE','1')),viewport={'width':390,'height':790},is_mobile=True,has_touch=True,locale='tr-TR')
    page.set_default_timeout(7000)
    page.route('**/*', route)
    page.on('pageerror',lambda e: print('error',str(e)[:240],flush=True))
    page.on('console',lambda msg: print(msg.type,msg.text[:165], flush=True) if msg.type=='error' else None)
    page.goto(origin+'#review-only')
    page.evaluate("""async () => setupReader(document.querySelector('iframe'), await (await fetch('/reader')).text())""")
    child=page.frames[1]
    child.locator('.mast').first.wait_for()
    assert child.locator('.reader').get_attribute('data-mode') == 'scroll'
    assert child.locator('.cover .pal-action').count() == 0
    cover = compare(page,'cover')
    child.locator('.cover .cta').first.click()
    expect(child.locator(".story-tools")).to_be_in_viewport()
    article = compare(page,'article')
    child.evaluate('scrollBy(0,350)')
    scrolled = compare(page,'scrolled')
    assert scrolled[0] == article[0]
    nav = child.locator('.article-nav')
    expect(nav.locator('.contents-pull')).to_have_text('1 / 9')
    original_y = child.evaluate('scrollY')
    nav.locator('.contents-pull').tap()
    drawer = child.locator('.quick-contents[data-side=left]')
    expect(drawer).to_be_visible()
    drawer.locator('.quick-list').evaluate('list=>list.scrollTop=440')
    contents = compare(page,'contents')
    assert contents[0] == [article[0][0], 'İçindekiler']
    drawer.locator('.quick-title button').tap()
    expect(drawer).to_be_hidden()
    assert abs(child.evaluate('scrollY')-original_y)<2
    child.locator('.story-tools button').first.click()
    assert child.locator('.other-articles .quick-row').count() == 8
    picker = compare(page,'picker')
    assert picker[0] == [article[0][0], 'Diğer yazılar']
    child.locator('.other-articles .quick-row').first.click()
    child.locator('.opening h1').first.wait_for()
    expect(nav.locator('.contents-pull')).to_have_text('2 / 9')
    nav.get_by_role('link', name=re.compile('Önceki yazı')).tap()
    expect(nav.locator('.contents-pull')).to_have_text('1 / 9')
    previous = compare(page,'previous')
    assert previous[0][0] == article[0][0]
    child.evaluate("window.location.hash = '#/oyunlar/'")
    child.locator('.game-row').first.wait_for()
    child.evaluate("scrollTo(0,450)")
    games = compare(page,'games')
    child.locator('.game-row > a').first.click()
    child.locator('.analysis-page [data-cp="ready"]').first.wait_for()
    board = compare(page,'board')
    assert page.url == origin+'#review-only'
    assert games[0][0] == '#/oyunlar/'
    assert 'mar-del-plata' in article[0][0] and 'Mar del Plata' in article[0][1]
    assert board[0][0] != games[0][0]
    assert max(cover[1],article[1],scrolled[1],picker[1],previous[1],contents[1],games[1],board[1]) < 20

if __name__=='__main__':
    out.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'))
        main(b)
        b.close()
