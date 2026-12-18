import {Chess, enter, launch, photos, publicRoot} from '../render.mjs';
import fs from 'node:fs';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
enter(import.meta.url);
const pics=photos.map(n=>publicRoot+'images/'+n);
let plates=Object.fromEntries(pics.map((f,i)=>['p'+i,f]));
for(const n of fs.readdirSync('../../reader/web/public/chesspublica/pieces/'))if(n.endsWith('.png')) plates[n.slice(0,-4)]='../../reader/web/public/chesspublica/pieces/'+n;
plates.signet='../favicon.svg';
const times=JSON.parse(fs.readFileSync('time.json'));
const matches=JSON.parse(fs.readFileSync('../../reader/web/src/data/archive-scores.json')).filter(g=>g.pgn.includes('Mar del Plata')&&g.pgn.includes('1982'));
function match(name,moves,cues,lengths){
 const sc=matches.find(g=>g.pgn.includes(name));
 const ch=new Chess();ch.loadPgn(sc.pgn);
 const hist=ch.history({verbose:true}).slice(-moves.length);
 const art=hist.map((m,i)=>{
  assert.equal(m.san,moves[i]);
  const c=new Chess(m.before);
  const men=c.board().flat().filter(x=>x).map(p=>({square:p.square,icon:p.color+p.type.toUpperCase()}));
  return {men,from:m.from,to:m.to,when:cues[i],dur:lengths[i],san:m.san,fen:m.after}
 });
 return art;
}
const games=[match('Panno',['Kxf6','Qe5#'],[26.09,27.42],[.37,.5]),match('Karpov',['Rxh4','Ke1','Re4+'],[36.18,37.53,40.25],[.44,.35,.56])];
assert.equal(games[1].at(-1).fen,'6k1/5p2/6p1/2pPp1Pp/2n1r3/2R5/8/4KB2 w - - 2 52');
const doc='<!doctype html><html lang="tr"><meta charset="utf-8"><base href="../"><link rel="stylesheet" href="../../reader/web/public/type/fonts.css"><body><canvas id="film" width=1080 height=1920></canvas><script src="design.js"></script></body></html>';
fs.writeFileSync('output/set.html',doc);
const mode=process.argv[2]||'check';
assert(['check','render','poster'].includes(mode),'Choose check, render or poster');
const browser=await launch();
const fps=30;
try{
 const page=await browser.newPage({viewport:{width:1080,height:1920}});
 page.on('pageerror',e=>{console.error(e)});
 await page.goto(pathToFileURL(process.cwd()+'/output/set.html').href);
 await page.evaluate(({plates,times,games})=>setup(plates,times,games),{plates,times,games});
 const test=await page.evaluate(()=>audit());console.log('checks',JSON.stringify(test).slice(0,620));
 assert.equal(test.n,21);
 assert.equal(test.check,'Re4+');
 if(mode==='poster'){
  const t=Number(process.argv[3]||1.05);
  assert(t>=0 && t<59.1);
  const image=await page.evaluate(t=>{ TL.forEach(v=>{v.s=80;v.end=90}); return getframe(t,1); },t);
  fs.writeFileSync('output/Jan-Timman-Kapak.jpg',Buffer.from(image,'base64'));
 }else if(mode==='check'){
  const ts=process.argv.slice(3).length?process.argv.slice(3).map(Number):[1.1,5.3,9.5,12.8,16.8,19.4,23.7,27.96,30.5,34.1,37.7,40.95,42.78,45.9,50.45,54.3,56.1,58.3];
  for(const [i,t] of ts.entries()){
   const data=await page.evaluate(t=>getframe(t,.31),t);
   fs.writeFileSync('output/sample-'+i+'.jpg',Buffer.from(data,'base64'));
  }
 }else{
  const start=+(process.argv[3]||0),end=+(process.argv[4]||1773);
  assert(Number.isInteger(start)&&Number.isInteger(end)&&start>=0&&start<end&&end<=1773);
  const out=start===0&&end===1773?'output/video.mp4':'output/segment.mp4';
  const x=spawn('ffmpeg',['-nostdin','-loglevel','error','-y','-f','image2pipe','-vcodec','mjpeg','-framerate','30','-i','pipe:0','-an','-vf','scale=in_range=full:out_range=limited:out_color_matrix=bt709,format=yuv420p','-c:v','libx264','-preset','veryfast','-crf','16','-threads','4','-g','60','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-movflags','+faststart',out],{stdio:['pipe','inherit','inherit']});
  let startTime=Date.now(),prev='';
  const fin=once(x,'exit');
  for(let i=start;i<end;i++){
   const current=await page.evaluate(({t,previous})=>{const key=cacheKey(t);if(key===previous)return null;return {data:getframe(t,1),key}},{t:i/fps,previous:prev});
   if(current){prev=current.key;var chunk=Buffer.from(current.data,'base64')}
   if(!x.stdin.write(chunk))await once(x.stdin,'drain');
   if(i%180===0)console.log(i,Date.now()-startTime);
  }
  x.stdin.end(); const [status]=await fin;assert.equal(status,0);
 }
}finally{await browser.close()}
