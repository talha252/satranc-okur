import { browser, phone, errors, origin } from './setup.mjs';
import { expect } from '@playwright/test';
import assert from 'node:assert/strict';

async function check(width,height){
  const p=await phone(width,height,'default');
  const c=await p.context().newCDPSession(p), feedback=[];
  await p.route('**/page-turn?*',r=>{
    const req=r.request();
    feedback.push([new URL(req.url()).search,req.headers()['x-okur-page']]);
    return r.fulfill({status:204});
  });
  const f=p.locator('.folio');
  const tap=s=>p.locator(s).first().tap();
  const done=async n=>{
    await expect(f).toHaveAttribute('data-leaf',String(n));
    await expect(p.locator('.curl-copy>*')).toHaveCount(0);
    await expect(f).toHaveAttribute('data-leaf',String(n));
    await p.waitForTimeout(85);
    assert.ok(await p.evaluate(()=>scrollY===0 && scrollX===0 && document.documentElement.scrollWidth<=innerWidth+1 && document.documentElement.scrollHeight<=innerHeight+1));
  };
  const touch=(kind,x=0,y=0)=>c.send('Input.dispatchTouchEvent',{type:'touch'+kind,touchPoints:['End','Cancel'].includes(kind)?[]:[{x,y}]});
  async function drag(x,final,dir=1,hold=0,cancel=false){
    // In landscape the Palavan puzzle occupies the lower-right of the cover.
    const landscapeCover = width>height && await f.getAttribute('data-leaf')==='0';
    const y=Math.round(height*(landscapeCover ? .46 : .63));
    await touch('Start',x,y);
    for(let i=1;i<=9;i++)await touch('Move',x+((final-x)*i/9), y-dir*i*1.5);
    await expect(p.locator('.folio.turning')).toHaveCount(1);
    await expect(p.locator('.curl-verso')).toHaveCSS('transform',/matrix/);
    assert.equal(await p.locator('.curl-copy [id]').count(),0);
    if(hold)await p.waitForTimeout(hold);
    await touch(cancel?'Cancel':'End');
  }
  await done(0);
  await expect(p.locator('.mast')).toBeVisible();
  await expect(p.locator('.cover .cta')).toBeInViewport();
  const w=width;
  const count=Number(await f.getAttribute('data-pages'));
  assert.ok(count>5);
  await drag(w*.82,w*.69,1,150);
  await done(0);assert.equal(feedback.length,0);
  await drag(w*.83,w*.22,1,0,true);
  await done(0);assert.equal(feedback.length,0);
  await drag(w*.83,w*.23);await done(1);
  assert.deepEqual(feedback,[['?haptic=1&sound=1','1']]);
  await expect(p.locator('.folio-window .art-prose').first()).toBeInViewport();
  await expect(p.locator('.tabs')).not.toBeInViewport();
  await drag(w*.81,w*.17);await done(2);
  await drag(w*.2,w*.78,-1);await done(1);
  await drag(w*.2,w*.78,-1);await done(0);
  await tap('.cover .cta');await done(1);
  await tap('.leaf-next');await done(2);
  await tap('.folio-head .aa');
  const settings=p.locator('.settings');
  await expect(settings.getByRole('switch',{checked:true})).toHaveCount(3);
  await settings.getByRole('switch',{name:'Sayfa sesi'}).tap();
  await tap('.settings button.paper');
  await tap('[aria-label="Kapat"]');
  await tap('.leaf-prev');await done(1);
  assert.deepEqual(feedback.at(-1),['?haptic=1&sound=0','1']);
  await tap('.folio-head .aa');
  await settings.getByRole('switch',{name:'Titreşim'}).tap();
  await tap('[aria-label="Kapat"]');
  const total=feedback.length;
  await tap('.leaf-next');await done(2);
  assert.equal(feedback.length,total);
  await p.locator('.folio-track input').evaluate((input)=>{
    input.value='6';input.dispatchEvent(new Event('input',{bubbles:true}));
  });
  await done(6);
  await tap('.folio-head .mark');
  await expect(p.locator('.folio-head .mark')).toHaveAttribute('aria-pressed','true');
  await done(6);
  assert.equal(await p.evaluate(()=>window.svsBack()),true);
  await done(0);
  await tap('.cover .issue-line');await expect(p.locator('.story')).toHaveCount(9);
  await p.evaluate(()=>window.svsBack());
  await done(0);
  await p.reload();
  await expect(p.locator('.resume.compact')).toBeVisible();
  await tap('.cover .resume.compact');
  await expect(p.locator('.folio-article')).toHaveCount(1);
  assert.ok(Number(await f.getAttribute('data-leaf'))>1);
  await tap('.toolbar .aa');
  await expect(settings.getByRole('switch',{checked:false})).toHaveCount(2);
  await tap('.settings [aria-label="Yazıyı büyüt"]');
  await tap('[aria-label="Kapat"]');
  await p.setViewportSize({width:height,height:width});
  await p.waitForTimeout(230);
  await expect(p.locator('.leaf-prev')).toBeInViewport();
  await p.setViewportSize({width,height});
  await p.waitForTimeout(230);
  await tap('.toolbar .aa');
  await settings.getByText('Analiz',{exact:true}).tap();
  await tap('[aria-label="Kapat"]');
  await expect(p.locator('.study-dock')).toBeVisible();
  await tap('.toolbar .aa');
  await settings.getByText('Akış',{exact:true}).tap();
  await tap('[aria-label="Kapat"]');
  await expect(p.locator('.folio,.study-dock')).toHaveCount(0);
  await tap('.toolbar .aa');
  await settings.getByText('Dergi',{exact:true}).tap();
  await tap('[aria-label="Kapat"]');
  await expect(f).toHaveCount(1);
  await p.emulateMedia({reducedMotion:'reduce'});
  await p.goto(origin+'/mar-del-plata-1982-jan-timman-ve-bir-zaferin-anatomisi/#oyun-1');
  await expect(p.locator('#oyun-1 .print-action')).toBeInViewport();
  const gameLeaf=await f.getAttribute('data-leaf');
  await tap('#oyun-1 .print-action');
  await expect(p.locator('.match-head')).toContainText('Timman');
  await p.evaluate(()=>window.svsBack());
  await expect(f).toHaveAttribute('data-leaf',gameLeaf);
  await expect(p.locator('#oyun-1 .print-action')).toBeInViewport();
  await tap('.leaf-next');
  await done(Number(gameLeaf)+1);
  await p.keyboard.press('ArrowLeft');await done(Number(gameLeaf));
  await p.close();
  console.log(width+'×'+height+' • curl, cancel, feedback, page selection, saved place, modes, rotation, analysis and reduced motion passed');
}
try{
  for (const [w,h] of [[393,852],[320,650],[780,360]])await check(w,h);
  assert.deepEqual([...errors],[]);
}finally{
  if(errors.size)console.log([...errors].slice(0,6));
  await browser.close();
}
