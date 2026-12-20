import { browser, phone, errors, origin } from './setup.mjs';
import { expect } from '@playwright/test';
import assert from 'node:assert/strict';

const article = '/1944-yilindan-selim-palavan-kimdir/';
const animation = 'Sayfa çevirme animasyonu';

async function check(width, height, legacy) {
  const page = await phone(width, height, 'magazine');
  const cdp = await page.context().newCDPSession(page);
  const feedback = [];
  await page.route('**/page-turn?*', r => {
    feedback.push(new URL(r.request().url()).search);
    return r.fulfill({ status: 204 });
  });
  const sheet = page.locator('dialog.quick-contents');
  const settings = page.locator('dialog[aria-label="Okuma ayarları"]');
  const toggle = name => settings.getByRole('switch', { name });
  const tap = selector => page.locator(selector).first().tap();
  const back = async () => assert.equal(await page.evaluate(() => window.svsBack()), true);
  const leaf = n => expect(page.locator('.folio')).toHaveAttribute('data-leaf', String(n));
  const closed = () => expect(sheet).not.toBeVisible();
  const finger = (kind, x, y) => cdp.send('Input.dispatchTouchEvent', {
    type: 'touch' + kind, touchPoints: x == null ? [] : [{ x, y }],
  });
  async function drag(dx, dy, { target, cancel, held } = {}) {
    const box = target && await page.locator(target).first().boundingBox();
    const x = box ? box.x + box.width / 2 : width * .77;
    const y = box ? box.y + box.height / 2 : height * .58;
    await finger('Start', x, y);
    for (let i = 1; i <= 8; i++) await finger('Move', x + dx * i / 8, y + dy * i / 8);
    if (held) await held();
    await finger(cancel ? 'Cancel' : 'End');
    await page.waitForTimeout(165);
  }
  // A transient curl can be created and removed before a Playwright assertion runs.
  const observeTurns = () => page.evaluate(() => {
    window.curlSeen = false;
    new MutationObserver(records => {
      if (document.querySelector('.folio.turning,.curl-copy>*') ||
        records.some(r => r.target.matches?.('.curl-copy') && r.addedNodes.length ||
          r.target.matches?.('.folio') && r.oldValue?.split(' ').includes('turning'))) window.curlSeen = true;
    }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'], attributeOldValue: true });
  });
  const noCurl = async () => assert.equal(await page.evaluate(() => window.curlSeen), false);
  if (legacy) {
    await page.evaluate(() => localStorage.setItem('svs1.turn', JSON.stringify({ sound: false, haptic: true })));
    await page.reload();
  }
  await leaf(0);
  await drag(0, -155);
  await expect(sheet).toBeVisible();
  await back();
  await closed();
  await leaf(0);
  await tap('.cover .aa');
  await expect(toggle(animation)).toBeChecked();
  await expect(toggle('Sayfa sesi')).toHaveAttribute('aria-checked', String(!legacy));
  await toggle(animation).tap();
  await expect(toggle('Titreşim')).toBeChecked();
  await expect(toggle('Sayfa sesi')).toHaveAttribute('aria-checked', String(!legacy));
  await settings.getByRole('button', { name: 'Kapat' }).tap();
  await page.reload();
  await leaf(0);
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('svs1.turn')).animation), false);
  await observeTurns();
  await drag(-width * .53, -7, { held: () => leaf(0) });
  await leaf(1);
  await expect.poll(() => feedback.length).toBe(1);
  assert.equal(feedback[0], '?haptic=1&sound=' + Number(!legacy));
  for (const [dx, dy, cancel] of [[0, -19], [-115, -115], [0, -148, true], [-170, -4, true]]) {
    await drag(dx, dy, { cancel });
    await closed();
    await leaf(1);
  }
  assert.equal(feedback.length, 1);
  await tap('.leaf-next');
  await leaf(2);
  await noCurl();
  await drag(2, -154);
  await expect(sheet).toBeVisible();
  await expect(sheet.locator('a.quick-row[aria-current="page"]')).toHaveCount(1);
  assert.ok(await sheet.evaluate(d => d.scrollWidth <= d.clientWidth + 1));
  await sheet.locator('a.quick-row[aria-current="page"]').tap();
  await closed();
  await leaf(2);
  assert.equal(page.url(), origin + '/');
  await tap('.folio-index');
  await expect(sheet).toBeVisible();
  await drag(0, 164, { target: '.contents-grip' });
  await closed();
  await leaf(2);
  await tap('.folio-index');
  await sheet.locator('input[type=search]').fill('palavan');
  await sheet.locator('a.quick-row[href="' + article + '"]').tap();
  await closed();
  await expect(page).toHaveURL(origin + article);
  await leaf(1);
  await tap('.leaf-next');
  await leaf(2);
  await noCurl();
  await back();
  await expect(page).toHaveURL(origin + '/');
  await leaf(2);
  await tap('.folio-index');
  await sheet.locator('a.quick-row[href="' + article + '"]').tap();
  await leaf(2);
  await page.reload();
  await leaf(2);
  await tap('.toolbar .aa');
  await expect(toggle(animation)).not.toBeChecked();
  await toggle(animation).tap();
  await settings.getByRole('button', { name: 'Kapat' }).tap();
  await leaf(2);
  await drag(width * .49, 0, { held: () => expect(page.locator('.folio.turning')).toHaveCount(1) });
  await expect(page.locator('.folio.turning')).toHaveCount(0);
  await leaf(1);
  await tap('.toolbar .aa');
  await expect(toggle(animation)).toBeChecked();
  for (const mode of ['Akış', 'Analiz']) {
    await settings.getByText(mode, { exact: true }).tap();
    await settings.getByRole('button', { name: 'Kapat' }).tap();
    await expect(page.locator('.folio')).toHaveCount(0);
    await tap('.contents-pull');
    await expect(sheet).toBeVisible();
    await sheet.getByRole('button', { name: /kapat/i }).tap();
    await closed();
    await page.goto(origin);
    await page.waitForSelector('.mast');
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator('.contents-pull')).toBeHidden();
    await tap('#headline a');
    await expect(page.locator('.contents-pull')).toBeInViewport();
    await back();
    await expect(page.locator('.mast')).toBeVisible();
    await page.evaluate(() => {
      document.documentElement.style.setProperty('--okur-inset-bottom', '30px');
      document.documentElement.style.setProperty('--okur-inset-right', '26px');
    });
    await page.evaluate(() => scrollTo(0, innerHeight + 200));
    await expect(page.locator('.contents-pull').first()).toBeInViewport();
    // Wait until the bar has moved clear of the tabs and the simulated insets.
    await page.locator('.article-nav').evaluate(el =>
      Promise.allSettled(el.getAnimations().map(animation => animation.finished)));
    const handle = await page.locator('.contents-pull').boundingBox();
    assert.ok(handle.y + handle.height <= height - 30 && handle.x + handle.width <= width - 26);
    await drag(0, -132, { target: '.contents-pull' });
    await expect(sheet).toBeVisible();
    await back();
    await closed();
    const y = await page.evaluate(() => scrollY);
    await drag(0, -148);
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(y + 20);
    await closed();
    await page.goto(origin + article);
    await tap('.toolbar .aa');
  }
  await settings.getByText('Dergi', { exact: true }).tap();
  await settings.getByRole('button', { name: 'Kapat' }).tap();
  await page.goto(origin);
  await leaf(0);
  await tap('.cover .cta');
  await leaf(1);
  await expect(page.locator('.folio.turning')).toHaveCount(0);
  await tap('.folio-head .aa');
  await settings.getByText('Akış', { exact: true }).tap();
  await settings.getByRole('button', { name: 'Kapat' }).tap();
  await expect(page.locator('#yazi')).toBeInViewport();
  await expect(page.locator('.contents-pull')).toBeInViewport();
  await page.close();
  console.log(width + 'px • contents gestures, return, search, instant turns, feedback and continuous modes passed');
}

try {
  await check(393, 852, false);
  await check(320, 650, true);
  assert.deepEqual([...errors], []);
} finally {
  await browser.close();
}
