"""Exercise Studio 0.2 with four isolated browser sessions and disposable data."""
from contextlib import contextmanager
import os
from pathlib import Path
import secrets
import socket
import subprocess
import sys
import tempfile
import time
from urllib.error import HTTPError
from urllib.request import urlopen

from playwright.sync_api import expect, sync_playwright


APP = Path(__file__).resolve().parents[1] / 'studio'


@contextmanager
def server(role, data, owner):
    # Reserve loopback ports independently of the developer's local Studio.
    with socket.socket() as sock:
        sock.bind(('127.0.0.1', 0))
        base = 'http://127.0.0.1:' + str(sock.getsockname()[1])
        proc = subprocess.Popen(
            [sys.executable, '-m', 'uvicorn', 'app:app', '--fd', str(sock.fileno()),
             '--no-access-log', '--log-level', 'warning'],
            cwd=APP, pass_fds=(sock.fileno(),),
            env=dict(os.environ, STUDIO_ROLE=role, STUDIO_OWNER=owner,
                     STUDIO_ORIGIN=base, STUDIO_DATA=data, REVIEW_URL=base + '/satranc-review/'))
    try:
        for _ in range(100):
            if proc.poll() is not None:
                raise RuntimeError(f'{role} test server stopped')
            try:
                with urlopen(base, timeout=1):
                    if role == 'admin':
                        raise AssertionError('Admin accepted an anonymous request')
                    break
            except HTTPError as exc:
                if role == 'admin' and exc.code == 403:
                    break
                raise
            except OSError:
                time.sleep(.1)
        else:
            raise RuntimeError(f'{role} test server timed out')
        yield base
    finally:
        proc.terminate()
        proc.wait(timeout=10)


def click(page, command):
    page.locator(f'[data-do="{command}"]:visible').first.click()


def fits(page):
    assert page.evaluate("""[document.documentElement, ...document.querySelectorAll('dialog[open]')]
        .every(el => el.scrollWidth <= el.clientWidth + 1)"""), 'Horizontal overflow'


def create_account(page, name, role):
    click(page, 'adduser')
    page.fill('#username', name)
    page.select_option('#userrole', role)
    click(page, 'create')
    temporary = page.input_value('#credentials').split('parola: ')[1].strip()
    click(page, 'close')
    return temporary


def sign_in(page, base, name, temporary):
    page.goto(base)
    page.fill('[name=user]', name)
    page.fill('[name=pw]', temporary)
    page.click('#authform button')
    new = secrets.token_urlsafe(22)
    page.fill('[name=again]', new)
    page.fill('[name=pw]', new)
    page.click('#authform button')
    page.wait_for_selector('.ws-stats')
    assert not page.locator('[data-do="nav:users"]:visible').count()
    fits(page)


def guide(page):
    click(page, 'guide')
    page.click('[data-learn=start]')
    page.click('[data-learn=sample]')
    assert page.input_value('[name=practice]')
    page.fill('[name=practice]', '<b>Son cümleyi tamamlayamadım.</b>')
    page.click('[data-learn=check]')
    expect(page.locator('.learn-practice .quote')).to_have_text('<b>Son cümleyi tamamlayamadım.</b>')
    expect(page.locator('.learn-progress progress')).to_have_attribute('value', '3')
    page.click('[data-learn=retry]')
    page.fill('.learn-search input', 'sifre')
    expect(page.locator('.team details:visible')).to_have_count(1)
    page.fill('.learn-search input', 'bilinmeyenkonu')
    expect(page.locator('.team details:visible')).to_have_count(0)
    page.fill('.learn-search input', 'gorev')
    page.get_by_text('Görev panosu ve son tarihler').click()
    fits(page)
    page.locator('.team [data-do="nav:tasks"]').click()
    page.wait_for_selector('.ws-board')
    assert not page.locator('[data-do="ws:new"]').count()
    click(page, 'nav:notes')
    page.wait_for_selector('.tabs')
    assert not page.locator('[data-do^="note:"]').count(), 'Practice created a real note'
    click(page, 'nav:home')
    page.wait_for_selector('.ws-stats')


def tasks(editor, reviewer, name, project):
    click(editor, 'nav:tasks')
    click(editor, 'ws:new')
    editor.select_option('#task-project', project)
    editor.fill('#task-title', 'İlk sahneye bir not bırak')
    editor.select_option('#task-assignee', label=name)
    editor.fill('#task-due', '2020-01-02')
    click(editor, 'ws:save')
    editor.wait_for_selector('.todo .ws-late')
    click(reviewer, 'nav:home')
    reviewer.wait_for_selector('.ws-stats .ws-late')
    click(reviewer, 'nav:inbox')
    reviewer.locator('.ws-unread').filter(has_text='İlk sahneye bir not bırak').first.click()
    reviewer.wait_for_selector('.todo .ws-card')
    fits(reviewer)
    assert not reviewer.locator('[data-do^="ws:edit:"]').count()
    reviewer.locator('.todo [data-do$=":doing"]').click()
    reviewer.wait_for_selector('.doing .ws-card')
    reviewer.locator('.doing [data-do$=":done"]').click()
    reviewer.wait_for_selector('.done .ws-card')
    click(editor, 'nav:home')
    editor.wait_for_selector('.ws-stats')
    click(editor, 'nav:tasks')
    editor.wait_for_selector('.done .ws-card')
    click(reviewer, 'nav:home')
    reviewer.wait_for_selector('.ws-stats')


def discussion(admin, editor, reviewer, contributor, name):
    click(reviewer, 'ws:reviews')
    reviewer.locator('dialog .ws-progress button').first.click()
    reviewer.wait_for_selector('#still[data-index="0"]')
    assert not reviewer.locator('[data-do^="edit:"]').count()
    click(reviewer, 'mark')
    reviewer.fill('#notetext', 'İlk sahne biraz hızlı geçti.')
    reviewer.click('#sendnote')
    reviewer.wait_for_selector('.annotator', state='hidden')
    click(reviewer, 'nav:home')
    expect(reviewer.locator('.ws-stats progress')).to_have_attribute('value', '1')
    click(reviewer, 'guide')
    expect(reviewer.locator('.learn-practice h3:visible')).to_have_text('İlk notunu gönderdin')
    click(reviewer, 'close')

    click(editor, 'nav:notes')
    editor.locator('[data-do^="note:"]').first.click()
    click(editor, 'ws:mention:' + name)
    draft = editor.input_value('#comment-text')
    assert draft.strip() == '@' + name
    editor.fill('#comment-text', draft + 'Bir saniye ekleyelim mi?')
    click(editor, 'ws:comment')
    editor.wait_for_selector('.ws-comment')
    click(reviewer, 'nav:inbox')
    reviewer.locator('.ws-unread').filter(has_text='senden bahsetti').click()
    reviewer.locator('.ws-comment [data-do^="ws:reply:"]').click()
    reviewer.fill('#comment-text', 'Evet, bir saniye yeterli.')
    click(reviewer, 'ws:mention:admin')
    click(reviewer, 'ws:comment')
    expect(reviewer.locator('.depth-1 .ws-quote')).to_contain_text('Bir saniye ekleyelim mi?')
    fits(reviewer)
    click(admin, 'nav:inbox')
    admin.locator('.ws-unread').filter(has_text='senden bahsetti').click()
    expect(admin.locator('.depth-1')).to_contain_text('bir saniye yeterli')
    click(admin, 'nav:inbox')
    click(admin, 'ws:readAll')
    expect(admin.locator('.ws-unread')).to_have_count(0)
    click(admin, 'nav:home')
    admin.wait_for_selector('.ws-feed')
    assert not admin.locator('[data-do="nav:inbox"] i').count()
    click(contributor, 'nav:notes')
    contributor.wait_for_selector('.tabs')
    assert not contributor.locator('[data-do^="note:"]').count(), 'Another member saw a private note'


def revise(contributor, editor, reviewer, project):
    click(contributor, 'nav:home')
    contributor.locator('.tile').first.click()
    assert not contributor.locator('[data-do="phase:ready"]').count()
    click(contributor, 'edit:' + project)
    contributor.fill('[data-sec="0"]', '5')
    contributor.wait_for_selector('#proof[src]')
    click(contributor, 'save')
    contributor.wait_for_selector('#still[src]')
    click(editor, 'nav:home')
    editor.locator('.tile[data-do="view:' + project + '"]').click()
    assert not editor.locator('[data-do=share]').count()
    click(editor, 'phase:ready')
    editor.wait_for_selector('[data-do="phase:draft"]')
    click(reviewer, 'nav:home')
    reviewer.wait_for_selector('.ws-stats')
    assert not reviewer.locator('.tile').count(), 'Previous review access remained open'
    click(reviewer, 'nav:notes')
    reviewer.locator('[data-do^="note:"]').first.click()
    reviewer.wait_for_selector('.depth-1')


def run():
    owner = secrets.token_hex(20)
    with (tempfile.TemporaryDirectory() as data, server('admin', data, owner) as private,
          server('review', data, owner) as public, sync_playwright() as pw):
        browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'))
        admin = browser.new_page(extra_http_headers={'Tailscale-User-Login': owner})
        editor = browser.new_page(viewport={'width': 1100, 'height': 800})
        reviewer = browser.new_page(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
        contributor = browser.new_page(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
        errors = []
        for page in (admin, editor, reviewer, contributor):
            page.set_default_timeout(15000)
            page.on('pageerror', lambda err: errors.append(str(err)))
        admin.goto(private)
        click(admin, 'nav:users')
        names = {role: role + '.' + secrets.token_hex(2)
                 for role in ('editor', 'reviewer', 'contributor')}
        credentials = {role: create_account(admin, name, role) for role, name in names.items()}
        click(admin, 'nav:home')
        tile = admin.locator('.tile').first
        project = tile.get_attribute('data-do').split(':')[1]
        tile.click()
        click(admin, 'share')
        for role in ('reviewer', 'contributor'):
            admin.locator('label').filter(has_text=names[role]).locator('input[name=assign]').check()
        click(admin, 'assign')
        admin.wait_for_selector('dialog', state='hidden')
        for page, role in ((editor, 'editor'), (reviewer, 'reviewer'), (contributor, 'contributor')):
            sign_in(page, public, names[role], credentials[role])
        assert editor.locator('.tile').count() == 2
        assert reviewer.locator('.tile').count() == contributor.locator('.tile').count() == 1
        guide(reviewer)
        tasks(editor, reviewer, names['reviewer'], project)
        discussion(admin, editor, reviewer, contributor, names['reviewer'])
        revise(contributor, editor, reviewer, project)

        # Changing permissions must revoke access even in a previously open tab.
        click(admin, 'nav:users')
        click(admin, 'role:' + names['editor'])
        admin.select_option('#userrole', 'reviewer')
        click(admin, 'setrole:' + names['editor'])
        admin.wait_for_selector('dialog', state='hidden')
        click(editor, 'nav:home')
        editor.wait_for_selector('#authform')
        assert not errors, errors
        browser.close()
    print('WORKSPACE FLOW PASS')


if __name__ == '__main__':
    run()
