import {createRequire} from 'node:module';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {dirname, resolve} from 'node:path';
import fs from 'node:fs';
import assert from 'node:assert/strict';

// Share the reader's pinned dependency tree, typefaces, games and board pieces.
const require=createRequire(new URL('../reader/web/package.json',import.meta.url));
const {chromium}=require('@playwright/test');
export const {Chess}=require('chess.js');
export const publicRoot='../../reader/web/public/';
export const photos=[
  'jan-timman-1973.jpg','jan-timman-amsterdam-1978-a.jpg',
  'jan-timman-amsterdam-1978-b.jpg','jan-timman-ibm-1978-12-tur.jpg',
  'jan-timman-leeuwarden-1979.jpg','jan-timman-tilburg-1979.jpg','karpov-timman-1979.jpg'
];
export function enter(source) {
  process.chdir(dirname(fileURLToPath(source)));
  fs.mkdirSync('output',{recursive:true});
}
export async function launch() {
  return chromium.launch({
    executablePath:process.env.CHROMIUM_PATH || undefined,
    args:['--disable-dev-shm-usage','--allow-file-access-from-files','--disable-gpu']
  });
}
export async function story(content, name, onlyCover=false) {
  const browser=await launch();
  try {
    const page=await browser.newPage({viewport:{width:1080,height:1350}});
    // Resolve relative assets from the source, leaving the checked-in JPEGs untouched.
    const html='output/'+name+'.html';
    fs.writeFileSync(html,content.replace('<head>','<head><base href="../">'));
    await page.goto(pathToFileURL(resolve(html)).href);
    await page.emulateMedia({media:'print'});
    await page.evaluate(()=>document.fonts.ready);
    assert(await page.evaluate(()=>[...document.images].every(im=>im.naturalWidth>0)), 'Missing image');
    const sections=page.locator('section');
    assert.equal(await sections.count(),7);
    const total=onlyCover?1:7;
    for(let i=0;i<total;i++){
      const file='output/'+name+'-0'+(i+1)+'.jpg';
      const card=sections.nth(i);
      const {width,height}=await card.boundingBox();
      assert.equal(width,1080);
      assert.equal(height,1350);
      await card.screenshot({type:'jpeg',quality:95,path:file});
    }
    await page.pdf({path:'output/'+name+'.pdf',printBackground:true,preferCSSPageSize:true,tagged:true,...(onlyCover?{pageRanges:'1'}:{})});
    console.log(name+' • '+total+' cards, 1080 × 1350, and PDF rendered');
  } finally {await browser.close();}
}
