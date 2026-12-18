import { browser, errors, origin, phone } from './setup.mjs';
import { expect } from '@playwright/test';
import assert from 'node:assert/strict';

// Three citations from Mat Temaları. Soraas matches after 20...Bxf6. In
// Taimanov, the printed rook is on h1 but the score ends with the rook on d1.
const slug = 'ornek-konumlar';
const markdown = `**Soraas - Kvisla**, *Tromsö 2006*

[FEN "r1q2rk1/1b3pp1/p4bP1/1p2p3/2p1P3/1BP3N1/PP2QPP1/3RK2R w - - 0 1"]

**Philidor - N.N.**, *1790*

[FEN "r3nrk1/pp3p1p/2p1b1pQ/4n1P1/2PqNB2/3B2KP/PP6/3R3R w - - 0 1"]

**Taimanov - Larsen**, *Havana 1967*

[FEN "7K/4kp2/p4n2/p5rp/B1P1p3/P3P3/5P2/7R w - - 0 1"]`;
const source = 'https://doi.org/10.6084/m9.figshare.4276523';
const credit = `[Source "Ana Schaigorodsky · Chess Database (2016)"]
[SourceURL "${source}"]
[License "https://creativecommons.org/licenses/by/4.0/"]
[Changes "Mainline only. Headers and notation normalized. Comments, clock data and variations removed."]`;
const scores = {
  Soraas: `[Event "Tromsoe Midnight Sun"]
[Site "Tromsoe"]
[Date "2006.07.02"]
[Round "9"]
[White "Soraas, Torben"]
[Black "Kvisla, Johannes Luangtep"]
[Result "1-0"]
[ECO "C77"]
${credit}

1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. d3 b5 6. Bb3 d6 7. c3 Be7 8. Nbd2
O-O 9. Nf1 d5 10. Qe2 dxe4 11. dxe4 Bb7 12. Ng3 Bd6 13. Nh4 Ne7 14. Bg5 Ng6
15. Nxg6 hxg6 16. h4 Be7 17. Rd1 Qc8 18. h5 c5 19. hxg6 c4 20. Bxf6 Bxf6 21.
Rh8+ Kxh8 22. Qh5+ Kg8 23. Qh7# 1-0`,
  Taimanov: `[Event "Capablanca mem"]
[Site "Havana"]
[Date "1967.??.??"]
[Round "6"]
[White "Taimanov, Mark E"]
[Black "Larsen, Bent"]
[Result "0-1"]
[ECO "E56"]
${credit}

1. d4 Nf6 2. c4 e6 3. Nc3 Bb4 4. e3 O-O 5. Bd3 c5 6. Nf3 d5 7. O-O Nc6 8. a3
dxc4 9. Bxc4 Ba5 10. Qd3 a6 11. dxc5 Qxd3 12. Bxd3 Bxc3 13. bxc3 Na5 14. Rb1
Bd7 15. c4 Ba4 16. c6 Bxc6 17. Bd2 Bxf3 18. gxf3 Nc6 19. Bc3 Rab8 20. Rfd1
Rfc8 21. f4 Kf8 22. Kg2 Ke7 23. f5 e5 24. Bc2 Rc7 25. Kf3 Rd8 26. Rxd8 Kxd8
27. Ba4 Nd7 28. h4 g6 29. fxg6 hxg6 30. h5 gxh5 31. Rh1 e4+ 32. Kf4 Ne7 33.
Ba5 b6 34. Bxd7 bxa5 35. Ba4 Ng6+ 36. Kf5 Rc5+ 37. Kf6 Ne5 38. Bb3 Ke8 39. Kg7
Ng4 40. Rd1 Rg5+ 41. Kh8 Nf6 42. Ba4+ Ke7 0-1`,
};

const endpoint = '/archive-data/db/export.pgn';
const soraas = {player:'Soraas', opponent:'Kvisla', year:'2006', limit:'24'};
const taimanov = {player:'Taimanov', opponent:'Larsen', year:'1967', limit:'24'};
const mention = (page,name) => page.locator('a.game-mention').filter({hasText:name}).first();
async function article(auto = true) {
  const page = await phone(393,852);
  if (!auto) await page.evaluate(() => localStorage.setItem('svs1.autoGames','false'));
  const articles = [{id:'kapak',slug,markdown,title:'Örnek konumlar',author:'Test',date:'2026',issue:1}];
  await page.route(origin+'/reader-catalog.json',r => r.fulfill({json:{revision:'auto-games',articles}}));
  const calls = [];
  await page.route(origin+'/archive-data/**',r => {
    const request = r.request();
    const url = new URL(request.url());
    const params = Object.fromEntries(url.searchParams);
    calls.push([request.method(),url.pathname,request.headers()['x-okur-archive'],params]);
    const body = url.pathname === endpoint ? scores[params.player] || '' : '';
    return r.fulfill({contentType:'text/plain',body});
  });
  await page.goto(origin+'/'+slug+'/');
  await expect(page.locator('a.game-mention')).toHaveCount(3);
  return {page,calls};
}
async function exact(page) {
  await mention(page,'Soraas').tap();
  await expect(page.locator('.archive-study pgn-study.cp-ready')).toHaveCount(1);
  await expect(page.locator('.archive-outcome')).toContainText('Konum eşleşti');
  await expect(page.locator('.archive-credit')).toHaveAttribute('href',source);
  await expect(page.locator('.position-link a')).toHaveAttribute('href',/r1q2rk1\/1b3pp1\/p4bP1\/1p2p3/);
}
async function automatic() {
  const {page,calls} = await article();
  // Confirm both scores were downloaded and saved before the first tap.
  await expect.poll(() => page.evaluate(() =>
    Object.keys(localStorage).filter(key => key.startsWith('svs1.db6.export.pgn?')).length
  ),{timeout:10000}).toBe(2);
  assert.deepEqual(calls.map(c=>c[3].player).sort(),['Soraas','Taimanov']);
  for (const call of calls) {
    assert.deepEqual(call,['GET',endpoint,'1',call[3].player === 'Soraas' ? soraas : taimanov]);
  }
  await exact(page);
  assert.ok(await page.evaluate(() => window.svsBack()));
  await mention(page,'Taimanov').tap();
  await expect(page.locator('.archive-status')).toContainText('konum doğrulanamadı');
  await expect(page.locator('.archive-study')).toHaveCount(0);
  await expect(page.locator('.candidate')).toHaveCount(0);
  await expect(page.getByRole('link',{name:'Arşivde elle ara'})).toHaveAttribute('href',
    '/veritabani/?player=Taimanov&opponent=Larsen&year=1967');
  assert.equal(calls.length,2,'Taps must reuse prefetched scores');

  // A fresh document removes the JS memory cache. Only WebView storage remains.
  await page.context().setOffline(true);
  await page.goto(origin+'/'+slug+'/');
  assert.equal(await page.evaluate(() => navigator.onLine),false);
  await exact(page);
  assert.equal(calls.length,2,'The offline board must use the saved score');
  assert.ok(await page.evaluate(() => window.svsBack()));
  await mention(page,'Taimanov').tap();
  await expect(page.locator('.archive-status')).toContainText('Uyuşmayan oyunlar gizlendi');
  await expect(page.locator('.candidate,.archive-study')).toHaveCount(0);
  assert.equal(calls.length,2,'Cached mismatched games must stay hidden without repeated downloads');
  await page.close();
  console.log('Article prefetch, anonymous skip, position match, hidden mismatch, manual search and offline replay passed');
}
async function manual() {
  const {page,calls} = await article(false);
  // Cover the startup delay in a clean WebView, with no cached games.
  await page.waitForTimeout(1500);
  assert.deepEqual(calls,[]);
  await exact(page);
  assert.deepEqual(calls,[['GET',endpoint,'1',soraas]]);
  await page.close();
  console.log('Automatic retrieval disabled, explicit tap retrieves only the selected score');
}
async function opening() {
  const p=await phone(393,852,'default');
  const calls=[];
  await p.route('**/page-turn?*',r=>r.fulfill({status:204,body:''}));
  await p.route(origin+endpoint+'**',r=>{
    calls.push(new URL(r.request().url()).searchParams.get('player'));
    return r.fulfill({contentType:'text/plain',body:''});
  });
  await p.waitForTimeout(850);
  assert.deepEqual(calls,[],'a closed issue must not request game data');
  await p.locator('.cover .cta').tap();
  await expect(p.locator('.folio-issue')).toHaveAttribute('data-open','true');
  await expect.poll(()=>calls,{timeout:10000}).toEqual(['Doğan']);
  await p.locator('.folio-head .aa').tap();
  const toggle=p.getByRole('switch',{name:'Oyunları otomatik getir'});
  await expect(toggle).toHaveAttribute('aria-checked','true');
  await toggle.tap();
  await expect(toggle).toHaveAttribute('aria-checked','false');
  await p.goto(origin+'/satranca-ilk-adim/7-mat-temalari/');
  await p.waitForTimeout(1800);
  assert.deepEqual(calls,['Doğan'],'the saved choice must also apply to a different chapter');
  await p.close();
  console.log('Closed cover, first turn, reading settings and persisted opt-out passed');
}
try {
  await opening();
  await automatic();
  await manual();
  assert.deepEqual([...errors],[]);
} finally {
  if (errors.size) console.log([...errors].slice(0,5));
  await browser.close();
}
