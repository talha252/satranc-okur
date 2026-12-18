import {browser,phone,errors,origin} from './setup.mjs';
import fs from 'node:fs';
import assert from 'node:assert/strict';

const articles=JSON.parse(fs.readFileSync(new URL('../src/data/articles.json',import.meta.url)));
function geometry() {
  const flow=document.querySelector('.folio-flow');
  const base=flow.getBoundingClientRect();
  const stride=base.width+parseFloat(getComputedStyle(flow).columnGap);
  const column=r=>Math.floor((r.left-base.left+3)/stride);
  const at=e=>column(e.getBoundingClientRect());
  const pages=Number(flow.closest('.folio').dataset.pages);
  const bottom=Array(pages).fill(0);
  const problems=[];
  const mark=rect=>{
    if(!rect.height||!rect.width)return;
    const page=column(rect);
    if(page>=0 && page<pages)bottom[page]=Math.max(bottom[page],rect.bottom-base.top);
  };
  const text=document.createTreeWalker(flow,NodeFilter.SHOW_TEXT);
  const range=document.createRange();
  while(text.nextNode()){
    const t=text.currentNode;
    if(!t.data.trim()||t.parentElement.closest('pre,svg,table'))continue;
    range.selectNodeContents(t);
    for(const rect of range.getClientRects())mark(rect);
  }
  for(const el of flow.querySelectorAll('img:not([aria-hidden]),.print-board,pre,table'))mark(el.getBoundingClientRect());
  for(const e of flow.querySelectorAll('figure,.print-position,.print-intro,.print-photo')){
    const rects=Array.from(e.getClientRects()).filter(r=>r.height>1);
    if(new Set(rects.map(column)).size>1)problems.push('split '+(e.className||e.tagName));
  }
  for(const cap of flow.querySelectorAll('.art-fen-caption')){
    if(at(cap.previousElementSibling)!==at(cap))problems.push('detached '+cap.textContent);
  }
  for(const san of flow.querySelectorAll('.print-san,.print-side')){
    const r=san.getBoundingClientRect();
    const dx=r.left-base.left-column(r)*stride;
    if(san.getClientRects().length>1 || dx+r.width>base.width+2)problems.push('split move '+san.textContent);
  }
  return {problems,fill:bottom.map(y=>Math.round(y*100/base.height)),
    links:flow.querySelectorAll('a.game-mention').length,
    diagrams:flow.querySelectorAll('.print-board').length};
}

async function check(width,height,size,all=false){
  const p=await phone(width,height,'default');
  await p.evaluate(size=>{
    localStorage.setItem('svs1.autoGames','false');
    localStorage.setItem('svs1.size',String(size));
  },size);
  const coverage=[];
  let diagrams=0;
  for(const article of articles){
    if(!all && !/^(?:mar-del-plata|at-ve-fil|aronian-|satranca-ilk-adim\/(?:3-|7-))/.test(article.slug))continue;
    await p.goto(origin+'/'+article.slug+'/');
    await p.waitForSelector('.folio[data-pages]');
    await p.evaluate(async()=>{
      await document.fonts.ready;
      await Promise.allSettled(Array.from(document.querySelectorAll('.folio-flow img'),img=>{
        img.loading='eager';
        return img.decode();
      }));
      await new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok)));
    });
    const result=await p.evaluate(geometry);
    assert.deepEqual(result.problems,[],article.slug+' '+JSON.stringify(result.problems.slice(0,4)));
    assert.ok(result.fill.every(y=>y>0),article.slug+' empty leaf');
    coverage.push(...result.fill.slice(0,-1));
    if(article.slug.startsWith('aronian-'))assert.ok(result.links>0,'inline annotation links');
    diagrams+=result.diagrams;
  }
  assert.ok(diagrams>0);
  const low=coverage.filter(n=>n<50).length;
  console.log(width+'×'+height+', size '+size+', '+diagrams+' boards, '+coverage.length+
    ' interior pages, '+low+' below half height, '+coverage.filter(n=>n<70).length+' below 70%');
  if(all)assert.ok(low<=Math.ceil(coverage.length*.01),'frequent large gaps');
  await p.close();
}
try{
  await check(393,852,2,true);
  await check(320,650,2,true);
  await check(427,935,4);
  assert.deepEqual([...errors],[]);
} finally {await browser.close();}

