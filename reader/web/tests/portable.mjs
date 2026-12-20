import { chromium, expect } from '@playwright/test';
import { createHash } from 'node:crypto';
import { checkCover } from './cover-flow.mjs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const file = resolve(process.argv[2] || 'build/Satranc-Okur-Web.html');
const url = pathToFileURL(file).href;
const text = readFileSync(file,'utf8');
const movie = text.includes('id="okur-film"');
assert(!text.includes('selim-palavan.jpg'));
assert(!text.includes('satrancokur://'));
assert(!text.includes('reader-status.json'));
assert(!text.includes('/archive-data/'));
// CI also checks the immutable reader download that predates this preview.
const legacy = createHash('sha256').update(text).digest('hex') ===
  '1a4063cf70053a5a1a05e73c8126899665ffe5aaa4abd8d048e2fcc6870b9416';
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url)));
assert(text.includes('Sürüm ' + (legacy ? '0.8.0' : pkg.version)));
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH || undefined});
const errors = new Set();
try {
  const page = await browser.newPage({locale:'tr-TR',isMobile:true,hasTouch:true,offline:true,
    deviceScaleFactor:1,viewport:{width:390,height:844}});
  page.setDefaultTimeout(7500);
  page.on('pageerror',e=>errors.add(e.stack?.slice(0,300) || e.message));
  page.on('console',m=>{if(m.type()==='error')errors.add(m.text().slice(0,300))});
  page.on('request',r=>{if(!r.url().startsWith(url) && !/^(data|blob):/.test(r.url()))errors.add(r.url().slice(0,150))});
  const tap = s => page.locator(s).first().tap();
  const title = page.locator('.pal-dialog h2');
  await page.goto(url);
  await page.waitForSelector('.cover .mast');
  await page.evaluate(()=>document.fonts.ready);
  if (!legacy) {
    await checkCover(page);
    await page.goto(url+'#/1944-yilindan-selim-palavan-kimdir/');
    await expect(page.locator('.reading .pal-action')).toBeVisible();
  }
  await page.waitForSelector('.pal-action');
  for (const [width,height] of [[320,560],[844,390],[1280,820],[390,844]]) {
    await page.setViewportSize({width,height});
    await tap('.pal-action');
    if (movie) {
      await expect(page.locator('video')).toBeVisible();
      const canPlay = await page.locator('video').evaluate(v=>v.canPlayType('video/mp4; codecs="avc1.42E01E, mp4a.40.2"'));
      if(canPlay) await page.waitForFunction(()=>document.querySelector('video')?.currentTime>0);
      await tap('.pal-dialog footer button');
    }
    await expect(title).toContainText('Kaleyi nereye');
    const box=await page.locator('.pal-board').boundingBox();
    assert(box.x>=0 && box.y>=0 && box.x+box.width<=width && box.y+box.height<=height);
    assert.equal(await page.locator('.pal-board img').count(),10);
    await tap('[aria-label="Kale f8"]');
    await expect(page.locator('.pal-caption p')).toContainText('Fg4');
    await tap('[aria-label="Kale c6"]');
    await expect(title).toContainText('Kc6!!');
    for (let i=1;i<8;i++) await tap('.pal-dialog [aria-label="Sonraki hamle"]');
    await expect(title).toContainText('Fxd3');
    await expect(page.locator('.pal-caption p')).toContainText('½–½');
    await tap('.pal-dialog [aria-label="Baştan başla"]');
    await expect(title).toContainText('Kaleyi nereye');
    await tap('.pal-dialog header button');
    await expect(page.locator('.pal-dialog')).toHaveCount(0);
    console.log('Puzzle OK at',width,height);
  }
  if (legacy) {
    await tap('.pal-action');
    await tap('.pal-dialog footer a');
  }
  await expect(page.locator('.opening h1')).toContainText('Palavan');
  await expect(page.locator('.reading img[alt="Tokatlıyan Oteli"]').first()).toHaveAttribute('src',/^data:image\/jpeg/);
  await tap('.toolbar button[aria-label="Geri"]');
  await expect(page.locator('.cover')).toBeVisible();
  await page.evaluate(() => scrollTo(0,0));
  await tap('.cover .mark');
  await page.reload();
  await expect(page.locator('.cover .mark').first()).toHaveAttribute('aria-pressed','true');
  await tap('.cover .aa');
  await expect(page.locator('.sync-settings,.db-setting,.sync-button')).toHaveCount(0);
  await tap('dialog.settings .read-modes button:nth-child(2)');
  await tap('dialog.settings [aria-label="Kapat"]');
  await tap('.tabs a[href="#/ara/"]');
  await expect(page.locator('.chapter')).toHaveCount(13);
  await page.locator('.query input').fill('Aronian Keymer');
  await expect(page.locator('.game-row')).toHaveCount(1);
  await tap('.game-row .mark');
  await tap('.game-row a');
  await expect(page.locator('pgn-study.cp-ready')).toHaveCount(1);
  await tap('.pgn-move[data-ply="6"]');
  await expect(page.locator('pgn-study .board-wrap .square-d3 img[data-piece="wB"]')).toHaveCount(1);
  await tap('.toolbar button[aria-label="Geri"]');
  await tap('.tabs a[href="#/kayitli/"]');
  await expect(page.locator('.game-row')).toHaveCount(1);
  await expect(page.locator('.story')).toHaveCount(1);
  await tap('.tabs a[href="#/oyunlar/"]');
  await expect(page.locator('.game-row')).toHaveCount(57);
  await expect(page.locator('.database-entry')).toHaveCount(0);
  await page.goto(url+'#/aronian-degismeli-caro-kann-dersi/#oyun-1');
  const link = page.locator('#oyun-1 a[href$="/oyun-2-izle/#hamle-7"]').first();
  await expect(link).toContainText('4. hamledeki notla');
  await link.tap();
  await expect(page.locator('.analysis-page pgn-study .board-wrap .square-d3 img[data-piece="wB"]')).toHaveCount(1);
  if (process.env.FULL_CATALOG) {
    await page.goto(url+'#/oyunlar/');
    await expect(page.locator('.game-row')).toHaveCount(57);
    const links = await page.locator('.game-row>a').evaluateAll(nodes=>nodes.map(a=>a.href));
    for (const href of links) {
      await page.goto(href);
      await expect(page.locator('.analysis-page [data-cp="ready"]')).toHaveCount(1);
      await expect(page.locator('.analysis-page .board-wrap img[data-piece]').first()).toBeVisible();
      await expect(page.locator('.pgn-error,.pgn-invalid-move,.player-error,.cp-game mark')).toHaveCount(0);
      await expect(page.locator('.position-link a')).toHaveAttribute('href', /^https:\/\/lichess.org\/analysis\//);
    }
    const articles = JSON.parse(readFileSync(new URL('../src/data/articles.json',import.meta.url)));
    for (const article of articles) {
      await page.goto(url+'#/'+article.slug+'/');
      await expect(page.locator('.opening h1')).toHaveCount(1);
      await expect(page.locator('.reading [data-cp="error"],.pgn-error,.player-error')).toHaveCount(0);
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),article.slug);
    }
    console.log(links.length,'individual boards and',articles.length,'article/chapter pages checked.');
  }
  assert.deepEqual([...errors],[]);
  console.log('Offline article, bookmarks, search, 13 chapters, 57 games and linked position OK.');
} finally {
  for (const error of errors) console.error(error);
  await browser.close();
}
