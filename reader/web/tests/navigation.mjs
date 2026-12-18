import { browser, phone, errors, origin } from './setup.mjs';
import { expect } from '@playwright/test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const data = JSON.parse(fs.readFileSync(new URL('../src/data/articles.json', import.meta.url)));
const role = (name) => '/yazar/' + name + '/';
const cover = data.find((a) => a.id === 'kapak');
const coverPath = '/' + cover.slug + '/';
const aronian = '/aronian-degismeli-caro-kann-dersi/';
const board = '/oyun' + aronian + 'oyun-2-izle/';
const activeURL = 'https://lichess.org/analysis/rnbqkbnr/pp2pppp/8/3p4/3P4/3B4/PPP2PPP/RNBQK1NR_b_KQkq_-_1_4';
async function check(width) {
  const p = await phone(width, 820);
  const tap = (sel) => p.locator(sel).first().tap();
  const back = async () => assert.ok(await p.evaluate(() => window.svsBack()));
  const fit = async () =>
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 2), p.url());
  await tap('.cover .bylink');
  await expect(p.locator('.identity h1')).toHaveText('FM Nazmi Can Doğan');
  await expect(p.locator('.profile .story')).toHaveCount(3);
  await tap('.choices a[href*="oyunlar"]');
  await expect(p.locator('.profile .game-row')).toHaveCount(15);
  await fit();
  await tap('.choices a[href*="yazilar"]');
  await tap('.story-hit[href="' + coverPath + '"]');
  await expect(p.locator('.inline-person[href="/oyuncu/jan-timman/"]')).not.toHaveCount(0);
  await tap('.article-actions a');
  await expect(p.locator('.references .game-row')).toHaveCount(14);
  await expect(p.locator('.related-score')).toContainText('Fischer');
  await tap('.choices a[href*="kaynaklar"]');
  await expect(p.locator('.source-row')).toHaveCount(6);
  await expect(p.locator('a[href*="gid=1279196"]')).toContainText('Garcia Palermo');
  await fit();
  await back();
  await expect(p.locator('article .opening')).toHaveCount(1);
  await tap('.inline-person[href="/oyuncu/jan-timman/"]');
  await expect(p.locator('.identity h1')).toHaveText('Jan Timman');
  await expect(p.locator('.game-row')).toHaveCount(13);
  await tap('.choices a[href*="yazilar"]');
  await expect(p.locator('.story-hit')).toHaveCount(1);
  await p.goto(origin + '/yazarlar/');
  await expect(p.locator('.person-row')).toHaveCount(7);
  const people = await p
    .locator('.person-row')
    .evaluateAll((rows) => rows.map((a) => [a.pathname, a.querySelector('h3').textContent]));
  assert.equal(people.length, 7);
  for (const [url, name] of people) {
    await p.goto(origin + url);
    await expect(p.locator('.identity h1')).toHaveText(name);
    const written = data
      .filter((a) => a.author === name && !a.unlisted)
      .map((a) => '/' + a.slug + '/')
      .sort();
    const found = await p
      .locator('.profile .story-hit')
      .evaluateAll((items) => items.map((a) => a.pathname).sort());
    assert.deepEqual(found, written);
    await fit();
  }
  await p.goto(origin + role('ogul-koseoglu'));
  await tap('.choices a[href*="ceviriler"]');
  await expect(p.locator('.story-hit')).toHaveCount(1);
  await tap('.story-hit');
  await expect(p.locator('.writer .bylink')).toHaveCount(2);
  await tap('.translated .bylink');
  await expect(p.locator('.profile h1')).toHaveText('Oğul Köseoğlu');
  await p.goto(origin + role('gorkem-sivri'));
  await tap('.choices a[href*="bolumler"]');
  await expect(p.locator('.chapter')).toHaveCount(13);
  await tap('a[href*="4-oyuna-baslarken"]');
  await tap('.article-actions a');
  await expect(p.locator('.game-row')).toHaveCount(7);
  const examples = await p.locator('.game-row strong').allTextContents();
  assert.deepEqual(examples.slice(0, 4), ['Örnek 4.1', 'Oyun 4.1', 'Oyun 4.2', 'Oyun 4.3']);
  await tap('.game-row a[href$="oyun-3/"]');
  await expect(p.locator('.match-head .small-label')).toHaveText('Oyun 4.2');
  await expect(p.locator('pgn-study.cp-ready')).toHaveCount(1);
  await tap('.game-actions a');
  await expect(p.locator('section#oyun-3')).toBeInViewport();
  await fit();
  await p.goto(origin + board);
  await tap('.pgn-move[data-ply="6"]');
  await expect(p.locator('.position-link a')).toHaveAttribute('href', activeURL);
  await tap('.match-player');
  await expect(p.locator('.identity h1')).toHaveText('Levon Aronian');
  await back();
  await expect(p.locator('.position-link a')).toHaveAttribute('href', activeURL);
  await tap('.game-actions > a:first-child');
  await expect(p.locator('#oyun-2-izle')).toBeInViewport();
  await p.goto(origin + coverPath);
  await tap('.outside-score');
  await expect(p.locator('.match-head h1')).toContainText('Robert James Fischer');
  await tap('.pgn-move[data-ply="29"]');
  await expect(p.locator('.position-link a')).toHaveAttribute(
    'href',
    'https://lichess.org/analysis/2k4r/pp2bppp/1qb5/8/4NP2/7P/PPP3P1/R1B1K1NR_w_KQ_-_1_16',
  );
  await tap('.game-actions a');
  await expect(p.locator('.outside-score')).toBeInViewport();
  await p.goto(origin + '/ara/');
  await p.locator('.query input').fill('dogan');
  await tap('.filters button:last-child');
  await expect(p.locator('.person-row')).toHaveCount(1);
  await expect(p.locator('.story')).toHaveCount(0);
  await tap('.person-row');
  await back();
  await expect(p.locator('.filters button[aria-pressed="true"]')).toHaveText('Yazarlar');
  await expect(p.locator('.query input')).toHaveValue('dogan');
  await p.close();
  console.log(
    width +
      'px • authors, roles, player links, references, 4 separate teaching examples, rendered FEN, return, filters',
  );
}
async function upgrade(dir) {
  dir = path.resolve(dir);
  const p = await phone();
  const previous = async (route) => {
    const pathname = decodeURIComponent(new URL(route.request().url()).pathname);
    // Starting with 0.6.0, opening the old cover story calls the native
    // archive. Keep using setup.mjs for that bridge during the asset swap.
    if (pathname.startsWith('/archive-data/')) return route.fallback();
    const asset = path.join(dir, route.request().isNavigationRequest() ? 'index.html' : pathname);
    if (!asset.startsWith(dir + path.sep) || !fs.existsSync(asset)) return route.abort();
    return route.fulfill({ path: asset });
  };
  await p.route('**/*', previous);
  await p.reload();
  await expect(p.locator('.tabs a')).toHaveCount(Number(process.env.OLD_TABS || 5));
  await p.locator('.cover .mark').tap();
  await p.locator('#headline a').tap();
  await p.locator('.toolbar .aa').tap();
  await p.locator('button.paper').tap();
  await p.locator('[aria-label="Kapat"]').tap();
  await p.evaluate(() => scrollTo(0, 1300));
  await p.waitForTimeout(650);
  await p.unroute('**/*', previous);
  await p.goto(origin + '/');
  await expect(p.locator('.tabs a')).toHaveCount(5);
  await expect(p.locator('.cover .mark')).toHaveAttribute('aria-pressed', 'true');
  await expect(p.locator('.reader.paper')).toHaveCount(1);
  await expect(p.locator('.resume')).toHaveAttribute('href', coverPath);
  await p.locator('.resume').tap();
  await p.waitForTimeout(1400);
  assert.ok(await p.evaluate(() => scrollY > 1000));
  await p.close();
  console.log('Previous web storage preserved through asset swap');
}
try {
  if (process.env.OLD_DIST) await upgrade(process.env.OLD_DIST);
  for (const width of [390, 320, 430]) await check(width);
  assert.deepEqual([...errors], []);
} finally {
  if (errors.size) console.log([...errors].slice(0, 6));
  await browser.close();
}
