import { browser, phone, errors, origin } from './setup.mjs';
import { expect } from '@playwright/test';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const articles = JSON.parse(fs.readFileSync(new URL('../src/data/articles.json', import.meta.url)));
const fits = async (p) => {
  const dims = await p.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
  if (dims[0] > dims[1] + 2) errors.add('overflow ' + p.url() + ' ' + dims.join('/'));
};
const goBack = async (p) => assert.equal(await p.evaluate(() => window.svsBack()), true);
async function scenario(width, height) {
  const p = await phone(width, height);
  const tap = (sel) => p.locator(sel).first().tap();
  await fits(p);
  await expect(p.locator('.story')).toHaveCount(8);
  await tap('.cover .mark');
  await tap('.cta');
  await expect(p.locator('.opening h1')).toContainText('Timman');
  await expect(p.locator('.toolbar .mark')).toHaveAttribute('aria-pressed', 'true');
  assert.ok(
    (await p.locator('a[aria-label="Yazıyı paylaş"]').getAttribute('href')).includes('satrancvs.com'),
  );
  await tap('.aa');
  await tap('button.paper');
  await tap('[aria-label="Yazıyı büyüt"]');
  await goBack(p);
  await expect(p.locator('dialog')).toHaveCount(0);
  await expect(p.locator('.art-prose').first()).toHaveCSS('font-size', '23px');
  await p.evaluate(() => window.scrollTo(0, 1120));
  await p.waitForTimeout(450);
  const y = await p.evaluate(() => scrollY);
  await goBack(p);
  await expect(p.locator('.resume')).toHaveCount(1);
  await p.reload();
  await expect(p.locator('.reader')).toHaveClass(/paper/);
  await tap('.resume');
  await p.waitForTimeout(1400);
  const y2 = await p.evaluate(() => scrollY);
  assert.ok(Math.abs(y - y2) < 85, 'restore ' + [y, y2]);
  await goBack(p);
  await tap('nav a[href="/ara/"]');
  await expect(p.locator('.chapter')).toHaveCount(13);
  const fill = (t) => p.locator('.query input').fill(t);
  await fill('dogan');
  await expect(p.locator('.story').first()).toContainText('Doğan');
  await fill('xzxz122zz');
  await expect(p.locator('.empty')).toHaveCount(1);
  await fill('timman karpov');
  await expect(p.locator('.game-row')).toHaveCount(1);
  await fill('Aronian Keymer');
  await expect(p.locator('.game-row')).toHaveCount(1);
  await tap('.game-row .mark');
  await tap('.game-row a');
  await expect(p.locator('pgn-study.cp-ready')).toHaveCount(1);
  await tap('.pgn-move[data-ply="6"]');
  await expect(p.locator('pgn-study .board-wrap .square-d3 img[data-piece="wB"]')).toHaveCount(1);
  await fits(p);
  await goBack(p);
  await expect(p.locator('.query input')).toHaveValue('Aronian Keymer');
  await tap('nav a[href="/kayitli/"]');
  await expect(p.locator('.game-row')).toHaveCount(1);
  await expect(p.locator('.story')).toHaveCount(1);
  await tap('.game-row .mark');
  await expect(p.locator('.game-row')).toHaveCount(0);
  await tap('nav a[href="/oyunlar/"]');
  await expect(p.locator('.game-row')).toHaveCount(32);
  await tap('.filters button:nth-child(2)');
  await expect(p.locator('.game-row')).toHaveCount(13);
  await p.goto(origin + '/aronian-degismeli-caro-kann-dersi/#oyun-1');
  const link = p.locator('#oyun-1 a[href$="/oyun-2-izle/#hamle-7"]').first();
  await expect(link).toContainText('4. hamledeki notla');
  await link.tap();
  await expect(p.locator('.analysis-page pgn-study .board-wrap .square-d3 img[data-piece="wB"]')).toHaveCount(
    1,
  );
  await fits(p);
  await p.close();
  console.log(
    width + 'px • navigation, settings, saved items, offline search, scroll restoration, links, board moves',
  );
}
async function catalog(width = 390) {
  const p = await phone(width, 844);
  await p.goto(origin + '/oyunlar/');
  const paths = await p.locator('.game-row>a').evaluateAll((els) => els.map((a) => a.pathname));
  assert.equal(new Set(paths).size, 32);
  for (const path of paths) {
    await p.goto(origin + path);
    await expect(p.locator('.analysis-page [data-cp="ready"]')).toHaveCount(1);
    await expect(p.locator('.analysis-page .board-wrap img[data-piece]').first()).toBeVisible();
    await expect(p.locator('.pgn-error,.pgn-invalid-move,.player-error,.cp-game mark')).toHaveCount(0);
    await fits(p);
  }
  console.log(width + 'px • all 32 individual game boards');
  for (const a of articles) {
    await p.goto(origin + '/' + a.slug + '/');
    await expect(p.locator('.opening h1')).toHaveCount(1);
    await p.waitForTimeout(210);
    await expect(
      p.locator('.reading [data-cp="error"],.pgn-error,.pgn-invalid-move,.player-error,.cp-game mark'),
    ).toHaveCount(0);
    await fits(p);
  }
  console.log(width + 'px • ' + articles.length + ' article and chapter pages');
  await p.close();
}
try {
  if (!process.env.ONLY_CATALOG)
    for (const [w, h] of [
      [390, 844],
      [320, 690],
      [430, 915],
    ])
      await scenario(w, h);
  if (!process.env.ONLY_SCENARIOS) await catalog(Number(process.env.TEST_WIDTH) || 390);
  assert.deepEqual([...errors], []);
} finally {
  if (errors.size) console.log([...errors].slice(0, 18));
  await browser.close();
}
