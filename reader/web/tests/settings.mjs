import {browser, phone, errors, origin} from './setup.mjs';
import {expect} from '@playwright/test';
import assert from 'node:assert/strict';

async function check(width, height) {
  const p=await phone(width,height,'default');
  // A status snapshot or stored preference from an older installation must
  // not enable application installation or background game lookups.
  const state={
    app:{configured:true,version:'1.0.0',state:'ready',checkedAt:1700000000000},
    magazine:{revision:'',state:'current',checkedAt:1700000000000}
  };
  let queries=0;
  await p.route('**/reader-status.json',r=>r.fulfill({json:state}));
  await p.route('**/archive-data/**',r=>{queries++;return r.fulfill({status:503});});
  await p.evaluate(()=>{
    localStorage.setItem('svs1.autoGames','true');
    localStorage.setItem('svs1.saved',JSON.stringify(['/abc/']));
  });
  const send=async change=>{
    Object.assign(state.magazine,change);
    await p.evaluate(()=>window.dispatchEvent(new Event('reader-status')));
  };
  const fits=async()=>assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await p.reload();
  await p.locator('.mast-tools .aa').first().tap();
  await expect(p.locator('dialog .db-setting')).toHaveCount(0);
  await p.locator('dialog .sync-settings').tap();
  await expect(p.locator('.update-page [role=status]')).toHaveText('Dergi güncel.');
  await expect(p.locator('.update-page a[href^="satrancokur://"]')).toHaveCount(1);
  await expect(p.locator('.check-now .cta')).toHaveAttribute('href','satrancokur://sync');
  await expect(p.locator('.check-now .cta')).toHaveText('Dergiyi yenile');
  await expect(p.locator('.update-switch,.offline-games,.offline-limits')).toHaveCount(0);
  await fits();
  await send({state:'checking'});
  await expect(p.locator('.check-now .cta')).toHaveAttribute('aria-disabled','true');
  await send({state:'error'});
  await expect(p.locator('.update-page [role=status]')).toContainText('Cihazdaki kopyayı');
  await send({state:'current',revision:'new-issue'});
  await expect(p.locator('.update-page [role=status]')).toHaveText('Yeni içerik hazır.');
  await fits();
  state.magazine.revision='';
  await p.goto(origin);
  await expect(p.locator('.mast-tools .ready-tag')).toHaveCount(0);
  await expect(p.locator('.reader')).toHaveAttribute('data-mode','scroll');
  await expect(p.locator('.cover .pal-action')).toHaveCount(0);
  await p.goto(origin+'/1944-yilindan-selim-palavan-kimdir/');
  await p.locator('.reading .pal-action').tap();
  await p.locator('[aria-label="Kale c6"]').tap();
  await expect(p.locator('.pal-caption h2')).toContainText('Kc6!!');
  assert(await p.evaluate(()=>window.svsBack()));
  await expect(p.locator('dialog.pal-dialog')).toHaveCount(0);
  await p.goto(origin);
  await p.locator('.tabs a[href="/ara/"]').tap();
  await expect(p.locator('.database-entry')).toHaveCount(0);
  await p.goto(origin+'/1944-yilindan-selim-palavan-kimdir/');
  await p.locator('.toolbar .aa').tap();
  await p.locator('dialog.settings').getByRole('button',{name:'Dergi',exact:true}).tap();
  await p.locator('dialog.settings [aria-label="Kapat"]').tap();
  await expect(p.locator('.folio[data-pages]')).toBeVisible();
  await expect(p.locator('a.game-mention, a[href^="/arsiv/"]')).toHaveCount(0);
  assert.deepEqual(await p.evaluate(()=>JSON.parse(localStorage.getItem('svs1.saved'))),['/abc/']);
  assert.equal(queries,0);
  await p.close();
}
try {
  await check(320,670);
  await check(412,912);
  assert.deepEqual([...errors],[]);
  console.log('Magazine refresh, puzzle, back navigation and isolation from legacy services passed.');
} finally {await browser.close();}
