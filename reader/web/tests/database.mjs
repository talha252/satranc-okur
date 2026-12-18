import { browser, phone, errors, origin } from './setup.mjs';
import { expect } from '@playwright/test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';

// Only the Android transport is simulated. The browser runs the packaged reader
// and its normal PGN parser, replay board, search and storage code.
const credit = {
  name: 'Ana Schaigorodsky · Chess Database (2016)',
  url: 'https://doi.org/10.6084/m9.figshare.4276523',
  license: 'CC BY 4.0',
  license_url: 'https://creativecommons.org/licenses/by/4.0/',
};
const changes = 'Mainline only. Headers and notation normalized. Comments, clock data and variations removed.';
const criteria = { player:'Doğan', opponent:'Test', event:'İzmir Açık', year:'1993', eco:'B17' };
const notation = '1. e4 c6 2. d4 d5 3. Nc3 dxe4 4. Nxe4 Nd7 5. Nf3 Ngf6 1-0';
function item(id) {
  return { id, white:'Doğan, Deniz', black:'Test, Ada', event:criteria.event, site:'İzmir',
    year:1993, date:'1993.??.??', round:String(id), eco:'B17', result:'1-0', source:credit.name };
}
function game(id) {
  const g = item(id);
  // The second row carries illegal SAN. It must never open a playable board.
  const line = id === 2 ? '1. e4 Qxh1 1-0' : notation;
  const tags = { Event:g.event, Site:g.site, Date:g.date, Round:g.round, White:g.white,
    Black:g.black, Result:g.result, ECO:g.eco, Source:g.source, SourceURL:credit.url,
    License:credit.license_url, Changes:changes };
  const header = Object.entries(tags).map(([k,v]) => '[' + k + ' "' + v + '"]').join('\n');
  return { ...g, source_url:credit.url, license:credit.license, license_url:credit.license_url,
    pgn:header + '\n\n' + line + '\n' };
}

async function check(width,height,entry) {
  const page = await phone(width,height);
  const fit = async () => assert.ok(await page.evaluate(() =>
    document.documentElement.scrollWidth <= innerWidth + 2), page.url());
  const back = async () => assert.equal(await page.evaluate(() => window.svsBack()),true);
  const root = page.locator('.database-search');
  const form = root.locator('form[role=search]');
  const input = key => form.locator('input[name="' + key + '"]');
  const button = name => root.getByRole('button',{name, exact:true});
  const results = root.locator('.database-result');
  const calls = [];
  let searches = 0, games = 0;
  await page.route(origin + '/archive-data/db/**',route => {
    const request = route.request(), url = new URL(request.url());
    const key = url.pathname.slice('/archive-data/db/'.length);
    if (key === 'export.pgn') return route.fallback();
    calls.push({key, params:url.searchParams, header:request.headers()['x-okur-archive'], method:request.method()});
    if (key === 'stats') return route.fulfill({json:{count:4670255, sources:[{...credit,
      count:4670255, years:[1515,2007], skipped:0}], updated:'2026-12-18T09:20:39Z', changes}});
    if (key === 'search') {
      if (++searches === 1) return route.fulfill({status:202,body:''});
      const offset = Number(url.searchParams.get('offset'));
      const player = url.searchParams.get('player');
      const count = player === 'Bulunmayan' ? 0 : 25;
      const items = Array.from({length:count},(_,i)=>item(i+1)).slice(offset,offset+24);
      return route.fulfill({json:{items, more:offset+24<count, offset, limit:24}});
    }
    if (/^games\/\d+$/.test(key)) {
      if (++games === 1) return route.fulfill({status:202,body:''});
      return route.fulfill({json:game(Number(key.split('/')[1]))});
    }
    errors.add('Unhandled database request ' + key);
    return route.fulfill({json:{}});
  });
  await page.goto(origin + entry);
  const link = page.locator('.database-entry');
  await expect(link).toHaveAttribute('href','/veritabani/');
  await link.tap();
  await expect(form).toBeVisible();
  await expect(root.locator('.database-info')).toContainText('4.670.255');
  await expect(root.locator('.database-examples a').first()).toBeVisible();
  await fit();
  await button('Oyun ara').tap();
  await expect(form.getByRole('alert')).toBeVisible();
  for (const [key,value] of Object.entries(criteria))
    await input(key).fill(key === 'eco' ? value.toLowerCase() : value);
  assert.equal(searches,0,'Editing a search must not send partial queries');
  await button('Oyun ara').tap();
  await expect(results).toHaveCount(24);
  const polls = calls.filter(c=>c.key==='search');
  assert.equal(polls.length,2);
  for (const {params} of polls) {
    for (const [key,value] of Object.entries(criteria)) assert.equal(params.get(key),value);
    assert.equal(params.get('limit'),'24');
    assert.equal(Number(params.get('offset')),0);
  }
  await expect(results.first()).toContainText('Deniz Doğan');
  await expect(button('Önceki sayfa')).toBeDisabled();
  await fit();
  await button('Sonraki sayfa').tap();
  await expect(results).toHaveCount(1);
  await expect(results.first()).toHaveAttribute('href','/veritabani/25/');
  await expect(button('Sonraki sayfa')).toBeDisabled();
  const returnTo = page.url();
  assert.equal(new URL(returnTo).searchParams.get('offset'),'24');
  await results.first().tap();
  await expect(page).toHaveURL(origin+'/veritabani/25/');
  await expect(page.locator('.archive-study pgn-study.cp-ready')).toHaveCount(1);
  assert.equal(calls.filter(c=>c.key==='games/25').length,2);
  await expect(page.locator('.archive-credit')).toHaveAttribute('href',credit.url);
  const position = page.locator('.position-link a');
  await expect(position).toHaveAttribute('href',/^https:\/\/lichess\.org\/analysis\//);
  const initial = await position.getAttribute('href');
  await page.locator('.pgn-move[data-ply="4"]').first().tap();
  await expect(position).not.toHaveAttribute('href',initial);
  const exportURL = new URL(await page.locator('.db-pgn').getAttribute('href'));
  assert.equal(exportURL.protocol,'satrancokur:');
  assert.equal(exportURL.hostname,'pgn');
  const board = new Chess();
  board.loadPgn(exportURL.searchParams.get('text'),{strict:true});
  assert.deepEqual(board.history(),['e4','c6','d4','d5','Nc3','dxe4','Nxe4','Nd7','Nf3','Ngf6']);
  await fit();
  await back();
  await expect(page).toHaveURL(returnTo);
  for (const [key,value] of Object.entries(criteria)) await expect(input(key)).toHaveValue(value);
  await expect(results).toHaveCount(1);
  await button('Önceki sayfa').tap();
  await expect(results).toHaveCount(24);
  await results.nth(1).tap();
  await expect(page.locator('.db-error')).toBeVisible();
  await expect(page.locator('.archive-study,.db-pgn')).toHaveCount(0);
  await back();
  await expect(results).toHaveCount(24);
  await button('Temizle').tap();
  for (const key of Object.keys(criteria)) await expect(input(key)).toHaveValue('');
  await input('player').fill('Bulunmayan');
  await button('Oyun ara').tap();
  await expect(root.locator('.database-results [role=status]')).toContainText('Eşleşen oyun bulunamadı');
  await expect(results).toHaveCount(0);
  await fit();
  for (const {header,method} of calls) {
    assert.equal(header,'1');
    assert.equal(method,'GET');
  }
  await page.close();
  console.log(width+'px • '+entry+' archive search, filters, polling, paging, replay, PGN, Back and invalid input passed');
}
try {
  await check(393,852,'/oyunlar/');
  await check(320,650,'/ara/');
  assert.deepEqual([...errors],[]);
} finally {
  if (errors.size) console.log([...errors].slice(0,6));
  await browser.close();
}
