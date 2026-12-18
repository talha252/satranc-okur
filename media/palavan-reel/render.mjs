import {Chess, enter, launch, publicRoot} from '../render.mjs';
import fs from 'node:fs';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';

enter(import.meta.url);
const mode=process.argv[2] ?? 'check';
assert(['check','render','poster'].includes(mode));
const plates={
  p0:'../palavan/Tokatliyan.jpg',p1:'../palavan/F_Marshall_R_Reti_1925.JPG',
  p2:publicRoot+'images/Capablanca.jpg',p3:'../palavan/Max_Euwe_in_Phoenix.jpg',
  signet:'../favicon.svg'
};
for (const n of fs.readdirSync(publicRoot+'chesspublica/pieces/')) {
  if (n.endsWith('.png')) plates[n.slice(0,-4)]=publicRoot+'chesspublica/pieces/'+n;
}
const times=JSON.parse(fs.readFileSync('script.json','utf8'));
function stamp(s) {return new Date(Math.round(1000*s)).toISOString().slice(11,-1).replace('.',',')}
const srt=times.map(([a,b,txt],i)=>{
  assert(a>=(times[i-1]?.[1]||0) && a<b && b<=60 && txt.split('\n').length<=2);
  return [i+1,stamp(a)+' --> '+stamp(b),txt].join('\n');
}).join('\n\n')+'\n';
fs.writeFileSync('output/Selim-Palavan-TR.srt',srt);
const ch=new Chess('2r5/1p6/3RB1nk/1K6/7P/3P3P/8/8 b - - 0 1');
const moves=[
  ['Rc6','1… Kc6!!',38.50,.52], ['Rxc6','2. Kxc6',41.60,.44],
  ['bxc6+','2… bxc6+',45.08,.40], ['Kc5','3. Şc5',46.30,.3],
  ['Nf4','3… Af4',46.88,.33], ['Bf5','4. Ff5',47.46,.30],
  ['Nxd3+','4… Axd3+',48.04,.31], ['Bxd3','5. Fxd3',48.62,.29]
].map(([san,tr,when,dur])=>{
  const men=ch.board().flat().filter(Boolean).map(p=>({square:p.square,icon:p.color+p.type.toUpperCase()}));
  const m=ch.move(san,{strict:true});
  assert.equal(m.san,san);
  return {men,from:m.from,to:m.to,when,dur,tr,san};
});
assert.equal(ch.fen().split(' ')[0],'8/8/2p4k/2K5/7P/3B3P/8/8');
assert.equal(moves[0].from,'c8');
console.log(times.length+' cues. Legal line: '+ch.history().join(' '));
const doc='<!doctype html><html lang="tr"><meta charset="utf-8"><base href="../"><link rel="stylesheet" href="../../reader/web/public/type/fonts.css"><body><canvas id="film" width="1080" height="1920"></canvas><script src="../reel/design.js"></script><script src="film.js"></script></body></html>';
fs.writeFileSync('output/set.html',doc);
const browser=await launch();
try {
  const page=await browser.newPage({viewport:{width:1080,height:1920}});
  page.on('pageerror',e=>{throw e});
  await page.goto(pathToFileURL(process.cwd()+'/output/set.html').href);
  await page.evaluate(data=>setup(...data),[plates,times,moves]);
  const image=async(t,k=1)=>Buffer.from(await page.evaluate(([t,k,poster])=>picture(t,k,poster),[t,k,mode==='poster']),'base64');
  if(mode==='poster')fs.writeFileSync('output/Selim-Palavan-Kapak.jpg',await image(2.3));
  if(mode==='check'){
    const ts=process.argv.length>3?process.argv.slice(3).map(Number):[2,6,9,12,16.6,20.4,24.6,29,32,35.2,38.9,42,43.4,45.4,47.2,49.6,51,55.5,59];
    for(const [i,t] of ts.entries())fs.writeFileSync('output/sample-'+i+'.jpg',await image(t,.36));
  }
  if(mode==='render'){
    const enc=spawn('ffmpeg',['-nostdin','-loglevel','error','-y','-f','image2pipe','-vcodec','mjpeg','-framerate','30','-i','pipe:0','-an','-vf','scale=in_range=full:out_range=limited:out_color_matrix=bt709,format=yuv420p','-c:v','libx264','-preset','veryfast','-crf','17','-threads','4','-g','60','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-movflags','+faststart','output/video.mp4'],{stdio:['pipe','inherit','inherit']});
    const fin=once(enc,'exit');
    for(let i=0;i<1800;i++){
      if(!enc.stdin.write(await image(i/30)))await once(enc.stdin,'drain');
      if(i%300===0)console.log(i/30,'seconds');
    }
    enc.stdin.end();
    assert.equal((await fin)[0],0);
  }
}finally {await browser.close()}
