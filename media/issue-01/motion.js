'use strict';
const W=1080,H=1920, left=82, right=941, max=right-left;
const C=document.createElement('canvas');C.width=W;C.height=H;document.body.append(C);
const ctx=C.getContext('2d',{alpha:false,willReadFrequently:true})
const db={}, deck=[], board=[];
const f=(a,b,x)=>a+(b-a)*x, cl=x=>Math.max(0,Math.min(1,x)), ease=x=>1-Math.pow(1-cl(x),3), smooth=x=>cl(x)**2*(3-2*cl(x));
const ink='#141714',cream='#f6efde', saffron='#fbb472', orange='#923d18', dark='#191916';
// Satır başındaki ~ işareti italik dizgiyi seçer.
const data=[
 {photo:'jan-timman-1973', kind:'intro'},
 {photo:'jan-timman-amsterdam-1978-a',kind:'bleed',fy:.045,fx:.42,height:1080,size:86,lines:['Mar del Plata, 1982:','~Jan Timman ve bir','~zaferin anatomisi'],y:909},
 {photo:'editor',kind:'frame',paper:'#f7ead6',height:600,size:116,lines:['İlk sayı,','~ilk hamle'],y:981},
 {photo:'salon',kind:'panel',paper:'#142c32',height:810,size:110,lines:['Karlsruhe','~ve yol ayrımları'],y:926},
 {photo:'at-fil',kind:'bleed',fx:.45,fy:.44,height:1080,size:92,lines:['At ve fil:','~Satrançta at mı daha','~değerli yoksa fil mi?'],y:927},
 {photo:'levon-aronian-2023',kind:'bleed',fx:.44,fy:.25,height:1070,size:95,lines:['Aronian’dan','~Değişmeli','~Caro-Kann dersi'],y:900,credit:'Frans Peeters  ·  CC BY-SA 2.0',shade:'#0c1020'},
 {kind:'board',paper:'#12332e',size:80,lines:['Amman’dan Muğla’ya:','~Türkiye’de reytingler','~aldatıcı mı?'],y:986},
 {photo:'three-zebras-drinking',kind:'frame',paper:'#f7f1e4',height:610,size:111,lines:['“Zebralar için','~Satranç”'],y:987},
 {photo:'Tokatliyan',kind:'postcard',paper:'#36251e',height:560,size:101,lines:['1944 yılından:','~Selim Palavan','~kimdir?'],y:981},
 {photo:'lucena-1497',kind:'print',paper:'#f6edd4',height:590,size:109,lines:['Satranca','~ilk adım'],y:987},
 {photo:'jan-timman-1973',kind:'outro'}
]
const TIMES=[0,2.48,8.56,11.88,16.07,20.48,24.02,29.43,33.32,36.87,39.48,44.1]
const typeface=(sz,font,w=500,italic=false)=>(italic?'italic ':'')+w+' '+sz+'px "'+font+'"'
const fill=(c,x=0,y=0,w=W,h=H)=>{ctx.fillStyle=c;ctx.fillRect(x,y,w,h)}
const save=(fn)=>{ctx.save();fn();ctx.restore()}
function fx(a,fn){if(a<=0)return;save(()=>{ctx.globalAlpha*=cl(a);fn()})}
function clip(x,y,w,h,fn){save(()=>{ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip();fn()})}
function font(s,face,w,italic=false,ls=0){ctx.font=typeface(s,face,w,italic);ctx.letterSpacing=ls+'px';ctx.textAlign='left';ctx.textBaseline='alphabetic';ctx.fontKerning='normal'}
function letters(str,x,y,col,align='left'){ctx.textAlign=align;ctx.fillStyle=col;ctx.fillText(str,x,y);ctx.textAlign='left'}
function sub(str,x,y,size,col,weight=500,track=0,align='left'){font(size,'DM Sans',weight,false,track);letters(str,x,y,col,align)}
function gradient(x,y,d,stops,span=0){let g=ctx.createLinearGradient(x,y,x+span,y+d);for(let [s,c] of stops)g.addColorStop(s,c);return g}
function checker(x,y,s,c1,c2){
 fill(c1,x,y,s,s);fill(c2,x+s,y,s,s);fill(c2,x,y+s,s,s);fill(c1,x+s,y+s,s,s)
}
function logo(x,y,s,color,accent,mark=true,center=false){
 save(()=>{
 font(s,'Fraunces',530,false,-s*.05)
 const a=ctx.measureText('Satranç').width+s*.2;
 font(s,'Fraunces',490,true,-s*.055);const b=ctx.measureText('vs.').width
 if(center)x-=(a+b+(mark?s*.93:0))/2
 if(mark){checker(x,y-.69*s,.341*s,color,accent);x+=.93*s}
 font(s,'Fraunces',530,false,-s*.05);letters('Satranç',x,y,color)
 font(s,'Fraunces',490,true,-s*.055);letters('vs.',x+a,y,accent)
 })
}
function photo(key,x,y,w,h,z=1,fx=.5,fy=.5,dy=0){
 const pic=db[key],q=Math.max(w/pic.width,h/pic.height)*z,sw=w/q,sh=h/q
 const sx=(pic.width-sw)*cl(fx),sy=(pic.height-sh)*cl(fy+dy)
 ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(pic,sx,sy,sw,sh,x,y,w,h)
}
function paper(cols){fill(cols);fx(.048,()=>ctx.drawImage(db.grain,0,0))}
function classic(s,t,r,end){
 const z=end?f(1.26,1.085,r):f(1.085,1.17,r)
 photo(s.photo,0,0,W,H,z,.58,.3)
 fill(gradient(0,0,H,[[0,'#0b0c0bcb'],[.12,'#0b0c0b80'],[.26,'#0b0c0b07'],[.47,'#0b0c0b26'],[.63,'#0b0c0bd5'],[.86,'#0b0c0bf9'],[1,'#0b0c0bfe']]))
 fill('#9e440c0d')
 const a=end?1:ease((t+.08)/.38)
 fx(a,()=>{sub('SAYI 01',left,239,32,cream,700,4);sub('Ekim–Kasım–Aralık 2026',right,239,32,cream,600,.4,'right')
 fill('#faf2dcaf',left,270,max,2)})
 const l=end?ease((t+.10)/.49):1
 save(()=>{ctx.translate(0,60*(1-l));fx(l,()=>{
   const y=1252;logo(W/2-14,y,165,cream,saffron,false,true)
   const len=397*(end?ease(t/.7):1);fill(saffron,W/2-len-51,1360,len,2);fill(saffron,W/2+51,1360,len,2)
   checker(W/2-22,1338,22,cream,saffron)
   if(end)sub('satrancvs.com',W/2,1483,48,cream,560,2,'center')
 })})
}
function header(i,t,fore,accent){
 ctx.save();if([1,3,4,5].includes(i)){ctx.translate(0,-46);ctx.shadowBlur=9;ctx.shadowColor='#0008'};logo(left,223,53,fore,accent)
 sub(('0'+i),right-75,220,32,fore,670,1,'right')
 sub('/ 09',right,220,29,fore,430,1,'right');ctx.restore()
}
function imageArea(s,i,t,u,a){
 let k=s.kind,zoom=1+(i%2===0?.065*(1-u):.063*u)
 if(k==='bleed'){
   const base=s.shade||'#141310';fill(base)
   photo(s.photo,0,0,W,s.height,zoom+.035,s.fx,s.fy,.04*(u-.5))
   fill(gradient(0,0,s.height,[[0,base+'cd'],[.17,base+'9c'],[.38,base+'00'],[.49,base+'00'],[.70,base+'63'],[.83,base+'dd'],[1,base]]),0,0,W,s.height)
   if(i===1)fill('#6c370f18')
 }else if(k==='panel'){
   paper(s.paper); photo(s.photo,0,0,W,s.height,zoom+.024,.52,.75)
   fill(gradient(0,0,670,[[0,'#0b202ddb'],[.48,'#0b202d49'],[1,'#0b202d05']]),0,0,W,s.height)
   fill(a,0,s.height-6,W,6)
 }else if(k==='frame'){
   paper(s.paper)
   const x=left,w=W-2*x,y=298
   photo(s.photo,x,y,w,s.height,zoom+.01,.49,.5)
   fill(a,x,y+s.height-7,w,7)
 }else if(k==='postcard'){
   paper(s.paper)
   save(()=>{ctx.translate(W/2,592);ctx.rotate(-.039+.024*u)
     const q=1+.042*u;ctx.scale(q,q)
     save(()=>{ctx.shadowColor='#0008';ctx.shadowBlur=36;ctx.shadowOffsetY=18;fill('#fff5db',-460,-292,920,584)})
     photo(s.photo,-440,-271,880,542)
   })
 }else if(k==='print'){
   paper(s.paper)
   const w=647,y=293;
   clip(0,y,W,598,()=>{
     fill('#251c12',0,y,W,598)
     photo(s.photo,0,y,W,598,1.1,.5,.45)
     fill('#251c12bc',0,y,W,598)
     photo(s.photo,W/2-w/2,y,w,598,1.05+.055*u,.5,.51-.1*u)
   })
   fill(ink,0,y-2,W,3);fill(ink,0,y+597,W,3)
 }else if(k==='board'){
   paper(s.paper)
   fx(.055,()=>{for(let sy=0;sy<5;sy++)for(let sx=0;sx<9;sx++)if((sx+sy)%2===0)fill('#ffde97',sx*135-64,279+sy*135,135,135)})
   diagram(t)
 }
}
function diagram(t){
 let sz=78, ox=(W-8*sz)/2,oy=293
 save(()=>{ctx.shadowBlur=28;ctx.shadowColor='#0006';ctx.shadowOffsetY=14;fill('#ffedca',ox-6,oy-6,8*sz+12,8*sz+12)})
 const q=smooth((t-.64)/.48)
 for(let r=0;r<8;r++)for(let c=0;c<8;c++){
   let x=ox+c*sz,y=oy+r*sz,p=board[r][c]
   fill((c+r)%2?'#92795c':'#ffebc9',x,y,sz,sz)
   if(r===0&&(c===3||c===4))fill('#edab41ab',x,y,sz,sz)
   if(p!=='.'&&p!=='q')ctx.drawImage(db[(p===p.toUpperCase()?'w':'b')+p.toUpperCase()],x+1,y+1,sz-2,sz-2)
 }
 ctx.drawImage(db.bQ,ox+(3+q)*sz+1,oy+1,sz-2,sz-2)
}
function block(s,i,t,fg,accent,muted){
 const d=deck[i-1], y=s.y, txt=d.cat||d.listLabel
 const clipname=i===9?'EK   /   '+txt.toLocaleUpperCase('tr'):txt.toLocaleUpperCase('tr')
 const time=t+.045
 const on=ease(time/.35)
 fx(on,()=>{font(26,'DM Sans',730,false,4.6);letters(clipname,left,y,accent)
   const st=left+ctx.measureText(clipname).width+30
   fill(accent,st,y-11,(right-st)*ease(time/.53),2)})
 let fs=s.size
 function set(line){font(fs,'Newsreader',line.startsWith('~')?450:530,line.startsWith('~'),-fs*.039)}
 while (s.lines.some(l=>{set(l);return ctx.measureText(l.replace('~','')).width>max+4}))fs--
 const lines=s.lines,lh=fs*.99
 let cy=y+55+fs*.77
 for(let [j,l] of lines.entries()){
   const k=ease((time-j*.044)/.37)
   fx(k,()=>{set(l);letters(l.replace('~',''),left-2,cy+46*(1-k),l.startsWith('~')?accent:fg)})
   cy+=lh
 }
 cy-=lh
 let paragraph=s.text
 const width=i===7?max*.78:max,face='DM Sans',ps=s.ps||40
 if(paragraph){
   cy+=71;let rows=[],l=''
   font(ps,face,440,false,-.32)
   for(let w of paragraph.split(' ')){
     let next=l?l+' '+w:w
     if(ctx.measureText(next).width>width){rows.push(l);l=w}else l=next
   }
   if(l)rows.push(l)
   let k=ease((time-.18)/.36)
   for(let ln of rows){
     fx(k,()=>letters(ln,left,cy+20*(1-k),fg))
     cy+=ps*1.24
   }
   cy-=ps*1.24
 }
 cy+=70
 const au=d.author+(d.translator?'   ·   Çeviri: '+d.translator:'')
 fx(ease((time-.205)/.39),()=>{
   fill(accent,left,cy-13,41,3)
   sub(au,left+59,cy,d.translator?31:34,muted,560,0)
 })
 if(s.credit)sub(s.credit,left,cy+60,25,muted,440,.5)
 s.bound=[Math.round(cy),fs]
}
function scene(i,t){
 const s=data[i],u=cl(t/(TIMES[i+1]-TIMES[i]))
 const light=[2,7,9].includes(i)
 const fg=light?ink:cream,accent=light?orange:saffron,muted=light?'#5c5141':'#ddd6ca'
 if(i===0||i===10)return classic(s,t,u,i===10)
 imageArea(s,i,t,u,accent)
 header(i,t,fg,accent)
 block(s,i,t,fg,accent,muted)
}
function frame(sec){
 if (!(sec>=0 && sec<TIMES.at(-1))) throw RangeError('Geçersiz zaman')
 const i=Math.max(0,TIMES.findLastIndex(v=>v<=sec))
 const dt=sec-TIMES[i]
 if(i>0&&dt<.32){
  scene(i-1,sec-TIMES[i-1])
  const t=dt/.32;const k=smooth(t)
  if(i===10||i===1){fx(k,()=>scene(i,dt))}
  else{
    const n=4
    if(!db.layer){db.layer=document.createElement('canvas');db.layer.width=W;db.layer.height=H}
    db.layer.getContext('2d').drawImage(C,0,0)
    scene(i,dt)
    for(let col=0;col<n;col++){
      const y=Math.round(H*(1-smooth((t-col*.043)/.871)))
      const x=((i%2===0)?col:n-1-col)*W/n
      if(y>0)ctx.drawImage(db.layer,x,0,W/n,y,x,0,W/n,y)
      if(y>0&&y<H)fill(saffron,x,y-4,W/n,4)
    }
  }
 }else scene(i,dt)
 return C
}
async function setup(items, assets){
 deck.push(...items)
 const excerpts=[null,items[0].excerpt,items[1].dek,items[2].dek.split('. ')[1]+'.',items[3].dek,items[4].dek.split('. ')[1],items[5].dek.split('?')[0]+'?',items[6].dek.split(': ')[1],null,items[8].dek]
 for(let i=1;i<=9;i++){
   const d=data[i],a=items[i-1]
   d.text=excerpts[i]
   if(i===1)d.ps=37
   if(d.lines.join(' ').replaceAll('~','')!==a.title)throw Error('Title check '+i)
   if(d.text&&!(a.dek||a.excerpt).includes(d.text))throw Error('Source check '+i)
   if(i===8)d.text=a.note
 }
 const fonts=await Promise.all([['Fraunces',530],['DM Sans',500],['Newsreader',550]].flatMap(([face,w])=>[0,1].map(ital=>document.fonts.load(typeface(85,face,w,ital),'İlk sayı, ilk hamle ŞÖğüç “satranç” 01'))))
 if(fonts.some(matches=>matches.length===0))throw Error('Yazı tipi yüklenemedi')
 // İnci – Al-Khatib, Muğla 2022. 6...Qe8!? öncesi.
 const m=['rnbq1rk1','ppp1ppbp','3p1np1','8','2PPP3','2N2N2','PP2BPPP','R1BQK2R']
 for(let line of m)board.push(line.replace(/[0-8]/g,a=>'.'.repeat(Number(a))))
 await Promise.all([...new Set([...data.map(d=>d.photo).filter(x=>x),'bK','bQ','bB','bR','bN','bP','wK','wQ','wB','wR','wN','wP'])].map(async k=>{
    const img=new Image()
    img.src=assets[k]
    await img.decode()
    db[k]=img
 }))
 const g=document.createElement('canvas');g.width=W;g.height=H;const gx=g.getContext('2d')
 const pix=gx.createImageData(W,H);let seed=14
 for(let i=0;i<pix.data.length;i+=4){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const m=seed>>>24;pix.data.set([m,m,m,255],i)}
 gx.putImageData(pix,0,0);db.grain=g
 return document.fonts.size
}
