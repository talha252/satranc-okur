import {browser, phone, errors, origin} from './setup.mjs';
import {expect} from '@playwright/test';
import assert from 'node:assert/strict';
import {game} from './db-fixture.mjs';

async function check(width, height) {
  const p=await phone(width,height,'default');
  const state={
    app:{configured:true,unmetered:true,privateFeed:true,version:'',state:'current',checkedAt:1700000000000},
    magazine:{revision:'',state:'current',checkedAt:1700000000000}
  };
  let queries=0;
  await p.route('**/reader-status.json',r=>r.fulfill({json:state}));
  await p.route('**/archive-data/db/games/**',r=>{queries++;return r.fulfill({status:503});});
  await p.evaluate(data=>{
    localStorage.setItem('svs1.db6.games/25', JSON.stringify({body:JSON.stringify(data),time:Date.now()-20*86400000}));
    localStorage.setItem('svs1.saved',JSON.stringify(['/abc/']));
    localStorage.setItem('svs1.last',JSON.stringify('/abc/'));
  },game(25));
  const send=async change=>{
    Object.assign(state.app,change);
    await p.evaluate(()=>window.dispatchEvent(new Event('reader-status')));
  };
  const fits=async()=>assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await p.locator('.mast-tools .sync-button').first().tap();
  const auto=p.getByRole('switch',{name:'Otomatik güncelleme'});
  const wifi=p.getByRole('switch',{name:'Yalnızca kotasız ağda'});
  await expect(auto).toHaveAttribute('href','satrancokur://auto-off');
  await expect(wifi).toHaveAttribute('aria-checked','true');
  await expect(wifi).toHaveAttribute('href','satrancokur://unmetered-off');
  await expect(p.locator('.update-meta')).toContainText('Tailscale');
  await fits();
  await send({unmetered:false});
  await expect(wifi).toHaveAttribute('href','satrancokur://unmetered-on');
  await send({configured:false,state:'disabled'});
  await expect(wifi).toHaveCount(0);
  await expect(auto).toHaveAttribute('href','satrancokur://auto-on');
  await expect(p.locator('.check-now .cta')).toHaveText('Dergiyi yenile');
  await send({configured:true,state:'error'});
  await expect(p.locator('.update-page p[role=status]')).toContainText('Tailscale');
  await expect(p.locator('[href="satrancokur://install"]')).toHaveCount(0);
  await send({state:'ready',version:'0.7.1'});
  await expect(p.locator('[href="satrancokur://install"]')).toBeVisible();
  await fits();
  const limits=p.locator('.offline-limits');
  await expect(limits.locator('[aria-pressed=true]')).toHaveText('1,5 MB');
  await limits.getByText('3 MB',{exact:true}).tap();
  await p.reload();
  await expect(limits.locator('[aria-pressed=true]')).toHaveText('3 MB');
  await p.locator('.offline-games a').tap();
  await expect(p.locator('.archive-study pgn-study.cp-ready')).toHaveCount(1);
  assert.equal(queries,0);
  await p.goto(origin+'/guncellemeler/');
  await p.locator('.offline-clear').tap();
  await p.locator('.offline-cancel').tap();
  await expect(p.locator('.offline-games a')).toHaveCount(1);
  await p.locator('.offline-clear').tap();
  await p.locator('.offline-confirm').tap();
  await expect(p.locator('.offline-games a')).toHaveCount(0);
  assert.deepEqual(await p.evaluate(()=>['db6.games/25','saved','last'].map(k=>JSON.parse(localStorage.getItem('svs1.'+k)))),[null,['/abc/'],'/abc/']);
  await p.goto(origin);
  await expect(p.locator('.mast-tools .ready-tag').first()).toHaveText('v0.7.1 hazır');
  await fits();
  await p.close();
}
try {
  await check(320,670);
  await check(412,912);
  assert.deepEqual([...errors],[]);
  console.log('Update switches and status, release badge, cache limits, expired offline board and safe clearing passed.');
} finally {await browser.close();}
