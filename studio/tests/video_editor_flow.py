"""Exercise the real editor, version history and export with disposable Studio data."""
import json
import os
from pathlib import Path
import secrets
import subprocess
from tempfile import TemporaryDirectory

from playwright.sync_api import expect, sync_playwright

if __package__:
    from .workspace_flow import click, fits, server
else:
    from workspace_flow import click, fits, server


def action(page, name, value=None):
    extra = '' if value is None else f'[data-value="{value}"]'
    page.locator(f'[data-v="{name}"]{extra}:visible').click()


def loaded(page, count):
    expect(page.locator('#ve-strip button')).to_have_count(count)
    expect(page.locator('#ve-load')).to_be_hidden(timeout=15000)
    expect(page.locator('#ve-frame .film-headline:visible').first).to_be_visible()
    fits(page)


def save(page, revision, button='save'):
    with page.expect_response('**/api/save') as event:
        action(page, button)
    response = event.value
    assert response.ok, response.status
    project = response.json()
    assert project['version'] == revision and project['phase'] == 'draft'
    expect(page.locator('dialog[open]')).to_contain_text(f'Sürüm {revision}')
    fits(page)
    action(page, 'continue')
    expect(page.locator('#ve-status')).to_have_text(f'Kaydedildi · Sürüm {revision}')
    return project


def template(page):
    click(page, 'video')
    loaded(page, 11)
    expect(page.locator('[data-v=history]')).to_be_hidden()
    action(page, 'exercise')
    text = page.locator('[data-key=text]')
    duration = page.locator('[data-key=duration]')
    expect(text).to_have_value('İlk sayı, ilk hamle')
    before = float(duration.input_value())
    action(page, 'plus')
    assert float(duration.input_value()) == round(before + 1, 2)
    action(page, 'undo')
    assert float(duration.input_value()) == before
    action(page, 'redo')
    assert float(duration.input_value()) == round(before + 1, 2)
    page.fill('#ve-title', 'Telefonda ilk video')
    text.fill('Değiştirilen başlık')
    expect(page.locator('#ve-frame .film-headline:visible').first).to_have_text('Değiştirilen başlık')
    action(page, 'right')
    loaded(page, 11)
    expect(page.locator('#ve-number')).to_have_text('Sahne 4 / 11')
    action(page, 'tab', 'look')
    page.select_option('[data-key=layout]', 'paper')
    page.select_option('[data-key=transition]', 'slide')
    action(page, 'tab', 'sound')
    expect(page.locator('[data-key=music]')).to_be_checked()
    page.fill('[data-key=volume]', '32')
    page.fill('[data-key=musicStart]', '6')
    with page.expect_response('**/api/video-music') as sound:
        action(page, 'play')
    assert sound.value.ok
    expect(page.locator('[data-v=play]')).to_have_text('Duraklat')
    action(page, 'play')
    first = save(page, 1)
    scene = first['scenes'][3]
    assert scene['text'] == 'Değiştirilen başlık' and scene['duration'] == round(before + 1, 2)
    assert scene['layout'] == 'paper' and scene['transition'] == 'slide'
    assert first['volume'] == 32 and first['musicStart'] == 6 and first['music']
    page.fill('#ve-title', 'Geçici ikinci sürüm')
    action(page, 'shape', '16:9')
    second = save(page, 2)
    assert second['aspect'] == '16:9' and second['id'] == first['id']
    action(page, 'history')
    expect(page.locator('dialog .ve-version')).to_have_count(2)
    page.locator('dialog [data-restore]').click()
    third = save(page, 3, button='restore')
    for key in ('id', 'title', 'aspect', 'scenes', 'volume', 'musicStart'):
        assert first[key] == third[key], key
    expect(page.locator('#ve-title')).to_have_value(first['title'])
    action(page, 'back')
    # Opening the template again must start a separate copy with no saved edits.
    click(page, 'video')
    loaded(page, 11)
    action(page, 'exercise')
    expect(text).to_have_value('İlk sayı, ilk hamle')
    assert float(duration.input_value()) == before
    action(page, 'back')


def export(page, folder):
    click(page, 'blankfilm')
    loaded(page, 1)
    page.fill('#ve-title', 'Kısa deneme')
    page.fill('[data-key=text]', 'Bir saniyelik video')
    page.fill('[data-key=duration]', '1')
    page.locator('[data-key=duration]').blur()
    action(page, 'shape', '1:1')
    loaded(page, 1)
    action(page, 'export')
    action(page, 'confirmExport')
    download = page.locator('[data-do="download:video.mp4"]')
    expect(download).to_be_visible(timeout=90000)
    with page.expect_download() as ready:
        download.click()
    target = Path(folder) / 'test.mp4'
    ready.value.save_as(target)
    probe = subprocess.check_output([
        'ffprobe', '-v', 'error', '-select_streams', 'v:0',
        '-show_entries', 'stream=codec_name,width,height,nb_frames,duration', '-of', 'json', target])
    stream, = json.loads(probe)['streams']
    assert stream['codec_name'] == 'h264'
    assert stream['width'] == stream['height'] == 1080
    assert int(stream['nb_frames']) == 30 and abs(float(stream['duration']) - 1) < .04
    page.locator('[data-do^="edit:"]').first.click()
    loaded(page, 1)
    expect(page.locator('[data-v=export]')).to_have_text('MP4 indir')
    expect(page.locator('[data-key=text]')).to_have_value('Bir saniyelik video')


def run():
    owner = secrets.token_hex(20)
    with TemporaryDirectory() as data, server('admin', data, owner) as base, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'))
        errors = []
        for mobile, width, height in ((True, 390, 844), (False, 1366, 860)):
            page = browser.new_page(extra_http_headers={'Tailscale-User-Login': owner},
                                    is_mobile=mobile, has_touch=mobile,
                                    viewport={'width': width, 'height': height})
            page.on('pageerror', lambda error: errors.append(str(error)))
            page.set_default_timeout(15000)
            page.goto(base)
            if mobile:
                template(page)
            else:
                export(page, data)
            page.close()
        assert not errors, errors
        browser.close()
    print('VIDEO EDITOR FLOW PASS')


if __name__ == '__main__':
    run()
