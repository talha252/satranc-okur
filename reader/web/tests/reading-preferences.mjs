import { expect } from '@playwright/test';
import assert from 'node:assert/strict';
import { browser, errors, origin, phone } from './setup.mjs';

const choose = (page, name) => page.locator('.settings').getByRole('button', { name, exact: true }).tap();
const back = page => page.evaluate(() => window.svsBack());

async function magazine() {
  const p = await phone(320, 568, 'magazine');
  const folio = p.locator('.folio');
  const leaf = n => expect(folio).toHaveAttribute('data-leaf', String(n));
  const leading = () => p.locator('.reading .art-prose p').first().evaluate(e => parseFloat(getComputedStyle(e).lineHeight));
  const seek = async n => {
    await p.locator('.folio-track input').evaluate((input, value) => {
      input.value = String(value);
      input.dispatchEvent(new Event('input', {bubbles: true}));
    }, n);
    await leaf(n);
  };
  await p.route('**/page-turn?*', route => route.fulfill({status: 204}));
  await leaf(0);
  await p.locator('.mast .aa').tap();
  await expect(p.locator('.spacing-options [aria-pressed=true]')).toHaveText('Normal');
  await expect(p.locator('.launch-options [aria-pressed=true]')).toHaveText('Kapak');
  assert(await p.locator('.settings').evaluate(e => e.scrollWidth <= e.clientWidth && e.scrollHeight > e.clientHeight));
  await choose(p, 'Kaldığım yer');
  await expect(p.locator('.settings [aria-label=Kapat]')).toBeInViewport();
  await choose(p, 'Kapat');
  await p.reload();
  await leaf(0); // No previous article.
  await p.evaluate(() => document.fonts.ready);
  await seek(6);
  await p.reload();
  await leaf(6); // Inline reading keeps its exact page.
  await p.evaluate(() => document.fonts.ready);
  await p.locator('.folio-head .aa').tap();
  const normal = await leading();
  await choose(p, 'Ferah');
  assert(await leading() > normal);
  await choose(p, 'Sıkı');
  assert(await leading() < normal);
  await choose(p, 'Normal');
  await choose(p, 'Kapat');
  await leaf(6); // Trying several settings must not move the paragraph anchor.
  await back(p);
  await leaf(0);
  await p.locator('.cover .resume.compact').tap();
  await expect(p.locator('.folio-article')).toHaveCount(1);
  const article = p.url();
  await seek(12);
  await p.goto(origin);
  await expect(p).toHaveURL(article);
  await leaf(12);
  await back(p);
  await leaf(0);
  await p.goto(origin + '/?sayi=1');
  await leaf(0);
  await p.goto(origin + '/#headline');
  await leaf(0);
  await p.evaluate(() => sessionStorage.setItem('svs1.keep-cover', '1'));
  await p.goto(origin);
  await leaf(0);
  await p.reload();
  await leaf(12);
  await back(p);
  await leaf(0);
  await p.locator('.mast .aa').tap();
  await choose(p, 'Kapak');
  await choose(p, 'Kapat');
  await p.reload();
  await leaf(0);
  await p.close();
}

async function continuous() {
  const p = await phone(390, 844, 'scroll');
  await p.locator('#headline a').tap();
  await p.locator('.toolbar .aa').tap();
  const article = p.url();
  await choose(p, 'Kaldığım yer');
  await choose(p, 'Kapat');
  await p.evaluate(() => scrollTo(0, 2100));
  await p.waitForFunction(() => JSON.parse(localStorage.getItem('svs1.position.' + location.pathname))?.y > 2000);
  await p.locator('.toolbar .aa').tap();
  await choose(p, 'Ferah');
  await choose(p, 'Kapat');
  const y = await p.evaluate(() => scrollY);
  assert(y > 1800);
  await p.goto(origin);
  await expect(p).toHaveURL(article);
  await expect(p.locator('.reader')).toHaveAttribute('data-spacing', 'relaxed');
  await expect.poll(() => p.evaluate(() => scrollY)).toBeCloseTo(y, -2);
  await back(p);
  await expect(p.locator('.mast')).toBeInViewport();
  await p.evaluate(() => localStorage.setItem('svs1.last', JSON.stringify('/no-longer-published/')));
  await p.reload();
  await expect(p.locator('.mast')).toBeInViewport();
  await p.close();
}

try {
  await magazine();
  await continuous();
  assert.deepEqual([...errors], []);
  console.log('Reading settings • compact dialog, spacing, cover, inline/standalone resume, Back and refresh guards passed');
} finally {
  await browser.close();
}
