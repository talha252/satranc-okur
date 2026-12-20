import { browser, phone, errors, origin } from './setup.mjs';
import { expect } from '@playwright/test';
import assert from 'node:assert/strict';

const first = {id:'first', issue:1, date:'2026', title:'İlk yazı', slug:'ilk-yazi', author:'Yayın Ekibi',
  markdown:'Bir önceki sayı.'};
const feature = {id:'kapak-2', issue:2, date:'Ocak 2027', title:'Deneme kapağı', slug:'deneme-kapagi',
  author:'Ayla Yılmaz', markdown:'Bu deneme yazısı henüz yayımlanmadı.\n\n' + 'Deneme paragrafı. '.repeat(200)};
const second = {...feature, id:'yeni', title:'Yeni yazı', slug:'yeni-yazi', markdown:'Çatalörneği çalışması.'};
let snapshot = {};
let state = {
  magazine: {state:'current', checkedAt:1700000000000, revision:''},
  app: {state:'disabled', configured:false, checkedAt:0, version:''}
};
const notify = p => p.evaluate(() => window.dispatchEvent(new Event('reader-status')));
async function mock(p) {
  await p.route('**/reader-catalog.json', r => r.fulfill({json:snapshot}));
  await p.route('**/reader-status.json', r => r.fulfill({json:state}));
}
async function cover(w,h) {
  const p = await phone(w,h);
  const [bottom, toolsTop, toolsBottom, firstLine, width] = await p.evaluate(() => [
    document.querySelector('.cover').getBoundingClientRect().bottom,
    document.querySelector('.cover-reading .story-tools').getBoundingClientRect().top,
    document.querySelector('.cover-reading .story-tools').getBoundingClientRect().bottom,
    document.querySelector('.cover-reading .art-prose').getBoundingClientRect().top,
    document.body.scrollWidth
  ]);
  assert.ok(Math.abs(bottom-h)<=1, [bottom,h]);
  assert.ok(Math.abs(toolsTop-bottom)<=1 && toolsBottom-toolsTop>=44 && toolsBottom-toolsTop<=56, [toolsTop,toolsBottom]);
  assert.ok(firstLine>=toolsBottom && firstLine<=toolsBottom+24, firstLine);
  assert.ok(width<=w+1);
  await p.locator('.cover .cta').tap();
  await expect.poll(() => p.evaluate(() => scrollY)).toBe(h);
  await expect(p.locator('.cover-reading .art-prose').first()).toBeInViewport();
  await expect(p.locator('.tabs')).not.toBeInViewport();
  assert.equal(p.url(),origin+'/');
  await p.evaluate(() => scrollTo(0,innerHeight+300));
  await p.waitForTimeout(240);
  assert.ok(await p.evaluate(() => JSON.parse(localStorage.getItem('svs1.last')).includes('mar-del-plata')));
  await p.reload();
  await expect(p.locator('.resume.compact')).toBeVisible();
  assert.equal(await p.evaluate(() => scrollY),0);
  await p.locator('.contents-icon').tap();
  await expect(p.locator('.story')).toHaveCount(9);
  await p.close();
}
async function refresh() {
  const p = await phone();
  await mock(p);
  await p.locator('.cover .mark').tap();
  await p.evaluate(() => scrollTo(0,innerHeight+250));
  await p.waitForTimeout(240);
  snapshot = {revision:'fixture-2', articles:[first,second,feature]};
  state.magazine.revision = snapshot.revision;
  await notify(p);
  await expect(p.locator('.sync-button.available')).toHaveCount(1);
  assert.ok(await p.evaluate(() => scrollY>innerHeight));
  await expect(p.locator('#headline')).toContainText('Mar del Plata');
  await p.evaluate(() => scrollTo(0,0));
  await notify(p);
  await expect(p.locator('#headline')).toContainText(feature.title);
  await expect(p.locator('.issue-line')).toContainText('Sayı 02');
  assert.ok(await p.evaluate(() => localStorage.getItem('svs1.saved').includes('mar-del-plata')));
  await p.locator('.contents-icon').tap();
  await expect(p.locator('.story')).toHaveCount(2);
  await p.locator('.editions a').last().tap();
  await expect(p.locator('.story')).toHaveCount(1);
  await p.locator('.back-cover').tap();
  await expect(p.locator('#headline')).toContainText(first.title);
  // The list starts on the selected issue. Search includes newer synced text.
  await p.locator('#headline a').tap();
  await p.locator('.contents-pull').tap();
  const quick = p.locator('.quick-contents');
  await expect(quick.locator('.quick-title a')).toContainText('Sayı 01');
  await expect(quick.locator('[href="/yeni-yazi/"]')).toHaveCount(0);
  await quick.locator('input').fill('Çatalörneği');
  await expect(quick.locator('.quick-row')).toHaveCount(1);
  await expect(quick.locator('.quick-row')).toContainText('Sayı 02');
  await quick.locator('.quick-row').tap();
  await expect(p.locator('.opening h1')).toHaveText(second.title);
  await p.evaluate(() => window.svsBack());
  await expect(p.locator('.opening h1')).toHaveText(first.title);
  await p.evaluate(() => window.svsBack());
  await expect(p.locator('#headline')).toContainText(first.title);
  await p.locator('.tabs a[href="/ara/"]').tap();
  await p.locator('.query input').fill('Çatalörneği');
  await expect(p.locator('.story-hit')).toHaveText(second.title);
  await p.locator('.story .bylink').tap();
  await expect(p.locator('.profile .story')).toHaveCount(2);
  state.magazine.state='error';
  await p.goto(origin);
  await expect(p.locator('#headline')).toContainText(feature.title);
  await p.locator('.sync-button').tap();
  await expect(p.locator('.update-page')).toContainText('Cihazdaki kopyayı');
  await expect(p.locator('[href="satrancokur://sync"]')).toHaveCount(1);
  await expect(p.locator('[href="satrancokur://configure"]')).toHaveCount(0);
  state.app = {state:'ready', configured:true, checkedAt:1700000000000, version:'0.8.1'};
  await notify(p);
  await expect(p.locator('[href="satrancokur://install"]')).toHaveCount(0);
  for (const patch of [{unlisted:true}, {markdown:'<script>alert(1)</script>'},
      {markdown:'[Link](satrancokur://install)'}, {markdown:'![x](https://example.com/x.png)'}, {slug:'../bad'}]) {
    snapshot = {revision:'broken-'+JSON.stringify(patch), articles:[{...feature, ...patch}]};
    state.magazine.revision = snapshot.revision;
    await p.goto(origin);
    await expect(p.locator('#headline')).toContainText('Mar del Plata');
    await expect(p.locator('.cover .mark')).toHaveAttribute('aria-pressed','true');
  }
  await p.close();
}
try {
  for (const [w,h] of [[390,844],[320,690],[430,915],[800,360]]) await cover(w,h);
  await refresh();
  assert.deepEqual([...errors],[]);
  console.log('Full screen, inline reading, resumption, simulated publication, search, offline and update states passed.');
} finally {
  if (errors.size) console.log([...errors].slice(0,8));
  await browser.close();
}
