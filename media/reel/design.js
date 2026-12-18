const W=1080,H=1920, black='#14110f',shadow='#0e0d0b',cream='#f6eedd',amber='#ffb461',caramel='#ac511c',tan='#d1c6b6',darktan='#655340';
const canvas=document.getElementById('film'), g=canvas.getContext('2d',{alpha:false,willReadFrequently:true});
const preview=document.createElement('canvas');const pg=preview.getContext('2d');
const A={};let TL,GAMES;
const stops=[0,3.62,7.08,10.98,14.09,21.06,25.32,28.97,35.44,44.07,51.68,57.36,59.10];
const round= Math.round;
const sat=v=>Math.min(1,Math.max(0,v));
const smooth=v=>sat(v)**2*(3-2*sat(v));
const pop=v=>1-(1-sat(v))**3;
const mix=(a,b,t)=>a+(b-a)*t;
let grain;
async function setup(plates,times,games){
 TL=times;GAMES=games;
 await Promise.all(Object.entries(plates).map(async([k,path])=>{let a=new Image();a.src=path;await a.decode();A[k]=a}));
 await Promise.all(['440 100px Fraunces','italic 420 100px Fraunces','600 36px "DM Sans"','460 52px "DM Sans"'].map(k=>document.fonts.load(k,'İıÖöĞğŞşÇçüÜı½éŽóJan Timman')));
 await document.fonts.ready;if(!document.fonts.check('italic 420 100px Fraunces'))throw Error('font');
 g.imageSmoothingQuality='high';
 grain=document.createElement('canvas');grain.width=420;grain.height=540;
 const gg=grain.getContext('2d'),im=gg.createImageData(420,540);let q=4821;
 for(let i=0;i<im.data.length;i+=4){q=(Math.imul(1664525,q)+1013904223)>>>0;let n=q>>31?255:0;im.data.set([n,n,n,q%9],i)}
 gg.putImageData(im,0,0);grain=g.createPattern(grain,'repeat');
}
function rect(x,y,w,h,c){g.fillStyle=c;g.fillRect(x,y,w,h)}
function rule(x,y,w,c=amber,h=2){rect(x,y,w,h,c)}
function paint(c){rect(0,0,W,H,c)}
function layer(alpha,fn){if(alpha<=0)return;g.save();g.globalAlpha*=sat(alpha);fn();g.restore()}
function typeface(size,f,w,ls){g.font=(f==='i'?'italic ':'')+w+' '+size+'px '+(f==='s'?'"DM Sans"':'Fraunces');g.letterSpacing=ls+'px';g.textBaseline='alphabetic'}
function txt(s,x,y,z,color=cream,f='s',w=500,align='left',max=944,ls=0){
 typeface(z,f,w,ls);let width=g.measureText(s).width;
 if(width>max){z*=max/width;typeface(z,f,w,ls);width=g.measureText(s).width}
 g.textAlign=align;g.fillStyle=color;g.fillText(s,x,y);return width;
}
function head(s,x,y,z,co=cream,it=false,align='left',max=930){return txt(s,x,y,z,co,it?'i':'r',it?390:460,align,max,-z*.032)}
function stamp(s,x,y,co=amber,align='left',z=29,max=900){return txt(s,x,y,z,co,'s',640,align,max,z*.132)}
function fade(x,y,w,h,pairs){
 let grad=g.createLinearGradient(x,y,x,y+h);pairs.forEach(([f,col])=>grad.addColorStop(f,col));rect(x,y,w,h,grad)
}
function photo(n,x,y,w,h,cx=.5,cy=.5){
 let p=A['p'+n];let k=Math.max(w/p.naturalWidth,h/p.naturalHeight),sw=w/k,sh=h/k;
 g.drawImage(p,(p.naturalWidth-sw)*cx,(p.naturalHeight-sh)*cy,sw,sh,x,y,w,h)
}
function fullplate(n,cx=.5,cy=.5,h=1600){photo(n,0,0,W,h,cx,cy);fade(0,0,W,h,[[0,'#0d0b0ac9'],[.26,'#0d0b0a00'],[.42,'#0d0b0a00'],[.72,'#100e0cd9'],[1,shadow]])}
function logo(y=224,co=cream,accent=amber,x=82,k=1){
 g.save();g.translate(x,y);g.scale(k,k);g.drawImage(A.signet,0,-39,38,38);
 let w=head('Satranç',53,0,54,co);head('vs.',61+w,0,54,accent,true);g.restore()
}
function mast(tag,dark=false){
 const co=dark?black:cream;logo(203,co,dark?caramel:amber,80,.92);stamp(tag,975,198,dark?darktan:cream,'right',24,505)
}
function credit(s,y,dark=false,center=false){
 txt('Arşiv  /  '+s,center?535:83,y,27,dark?darktan:tan,'s',460,center?'center':'left',872,.7)
}
function reveal(t,y,fn,span=.54,amt=42){
 let u=pop(t/span);if(u<=0)return;
 layer(sat(t/(span*.62)),()=>{g.translate(0,y+amt*(1-u));fn()})
}
function subtitle(t,dark){
 const mark=TL.find((c,i)=>t>=c.s-.055&&t<Math.min(c.end+.13,TL[i+1]?TL[i+1].s-.07:57.34));if(!mark)return;
 const lines=mark.t.split('\n');let end=Math.min(mark.end+.135,TL[mark.i+1]?.s-.06||57.34);let a=Math.min(sat((t-mark.s+.055)*12),sat((end-t)*14));
 const color=dark?black:cream;
 layer(a,()=>{
  const pos=lines.length===2?1444:1477;
  for(let j=0;j<lines.length;j++)txt(lines[j],520,pos+66*j,52,color,'s',530,'center',888,-.65);
 })
}
function blankframe(t,dark){
 let color=dark?caramel:amber;
 let frac=sat(t/59.1);rule(80,1597,882,dark?'#28160634':'#eee3cc36',2);rule(80,1596,882*frac,color,4);
}
function board(t,b){
 let white=b===0;paint(white?cream:shadow);
 mast(b===0?'04   /   12 ŞUBAT 1982':'05   /   13 ŞUBAT 1982',white);
 let moveSet=GAMES[b],m=moveSet[0];for(let q of moveSet)if(t>=q.when-q.dur)m=q;
 let k=smooth((t-(m.when-m.dur))/m.dur),first=t<moveSet[0].when-moveSet[0].dur;
 let ink=white?black:cream,ac=white?caramel:amber;
 const px=116,py=414,unit=101;
 const xpos=s=>px+(s.charCodeAt(0)-97)*unit, ypos=s=>py+(8-Number(s[1]))*unit;
 let q=t-m.when;
 let notation={'Kxf6':'40…Şxf6','Qe5#':'41. Ve5#','Rxh4':'50…Kxh4','Ke1':'51. Şe1','Re4+':'51…Ke4+'};
 head(b?'Karpov':'Timman',80,331,78,ink,false,'left',320);
 txt('–',394,331,65,ac,'r',410,'center');head(b?'Timman':'Panno',449,331,78,ink,true,'left',344);
 stamp(b?'0 – 1':'1 – 0',951,325,ac,'right',28,163);
 if(t<(b?41.88:27.45))rect(826,267,151,88,white?cream:shadow);
 g.save();g.shadowBlur=40;g.shadowOffsetY=13;g.shadowColor='#0b070532';rect(px,py,unit*8,unit*8,'#493624');g.restore();
 for(let r=0;r<8;r++)for(let c=0;c<8;c++){
  rect(px+c*unit,py+r*unit,unit,unit,(r+c)%2?'#ab8b6c':'#f5e7ce');
  if(c===0)txt('87654321'[r],px-27,py+r*unit+60,27,white?darktan:tan,'s',500,'right');
  if(r===7)txt('abcdefgh'[c],px+c*unit+unit/2,py+unit*8+38,26,white?darktan:tan,'s',500,'center');
 }
 if(!first){
  layer(sat(k*4),()=>{rect(xpos(m.from),ypos(m.from),unit,unit,'#f6c986');rect(xpos(m.to),ypos(m.to),unit,unit,'#fa9b3f')});
  if(m===moveSet.at(-1)&&q>0){
   let king=b?'e1':'f6';
   layer(pop(q/.26),()=>{
    rect(xpos(king),ypos(king),unit,unit,'#d1764e');
    if(b===1){rect(xpos('e4')+49.5,ypos('e4')+unit,3,2*unit,'#a9480e9c')}
   })
  }
 }
 const piece=(key,x,y,jump=0)=>{
  g.save();g.shadowColor='#200d0050';g.shadowOffsetY=4+jump*6;g.shadowBlur=5+jump*4;let pad=7-jump*3;g.drawImage(A[key],x+pad,y+pad-jump*14,unit-2*pad,unit-2*pad);g.restore()
 }
 for(let a of m.men){
  if(a.square===m.from)continue;
  layer(a.square===m.to?1-smooth((k-.65)/.35):1,()=>piece(a.icon,xpos(a.square),ypos(a.square)))
 }
 let who=m.men.find(x=>x.square===m.from);piece(who.icon,mix(xpos(m.from),xpos(m.to),k),mix(ypos(m.from),ypos(m.to),k),Math.sin(k*Math.PI));
 const display=moveSet.filter(move=>t>move.when-.02).at(-1);
 if(display){reveal(t-display.when+.03,1354,()=>head(notation[display.san],520,0,83,ac,true,'center'),.24,14)}
 else stamp(white?'SİYAH OYNAR':'SİYAH OYNAR',520,1335,ac,'center',25);
 txt('Taşlar  /  Colin M. L. Burnett   ·   CC BY-SA 3.0',80,1661,23,white?darktan:tan,'s',430);
}
function frame(t){
 let scene=stops.findLastIndex(s=>t>=s),u=t-stops[scene],rem=stops[scene+1]-t,dark=[2,4,6,9].includes(scene);
 paint(dark?cream:shadow);
 switch(scene){
 case 0:{
  fullplate(5,.50,.31,1610);
  mast('SATRANÇ TARİHİNDEN');
  reveal(u+.12,931,()=>stamp('MAR DEL PLATA, 1982',83,0),.52,24);
  reveal(u+.07,1089,()=>head('Jan Timman’ın',73,0,142,cream,false,'left',910),.57);
  reveal(u-.18,1224,()=>head('geri dönüşü',74,0,146,amber,true),.62);
  credit('Tilburg, 1979',1330);
  break
 }
 case 1:{
  photo(4,0,0,W,1228,.23,.55);
  fade(0,0,W,1228,[[0,'#100e0dbb'],[.28,'#100e0d00'],[.51,'#100e0d00'],[.97,shadow]]);
  mast('MAR DEL PLATA');
  reveal(u,1038,()=>head('4 gün',70,0,197,cream,false),.65);
  reveal(u-.17,1215,()=>head('önce',78,0,206,amber,true),.69);
  credit('Leeuwarden, 1979',1325);
  break
 }
 case 2:{
  mast('ARJANTİN',true);
  photo(1,0,287,W,566,.5,.935);
  credit('Amsterdam, 1978',901,true);
  reveal(u-.02,1119,()=>head('Mar del Plata',70,0,137,black),.56);
  reveal(u+.12,1312,()=>head('1982',71,0,211,caramel,true),.73);
  break
 }
 case 3:{
  fullplate(2,.49,.35,1530);mast('HOLLANDA');
  reveal(u,1089,()=>head('Jan Timman',79,0,132),.61);
  reveal(u-.25,1191,()=>stamp('DÜNYA SIRALAMASINDA İKİNCİ',86,0,amber,'left',27),.5,30);
  credit('Amsterdam, 1978',1307);break
 }
 case 4:{
  mast('8 – 9 ŞUBAT 1982',true);
  photo(4,0,277,W,532,.5,.50);
  credit('Leeuwarden, 1979',856,true);
  for(let j=0;j<2;j++){
   reveal(t-[14.11,15.9][j],973+j*112,()=>{
    stamp('0'+(j+1),80,-4,caramel,'left',28);head(j?'Ulf Andersson':'Bent Larsen',170,0,69,black);head(j?'½':'0',946,0,74,caramel,false,'right');rule(81,27,865,'#b6a48a',2)
   },.39,27)
  }
  reveal(t-18.23,1310,()=>{head('½',78,0,175,caramel,true);head('puan',248,0,126,black)},.51,40);
  break
 }
 case 5:{
  fullplate(1,.5,.06,1596);mast('03   /   10 ŞUBAT 1982');
  reveal(u,957,()=>stamp('İLK GALİBİYET',84,0));
  reveal(u+.07,1111,()=>head('Timman',74,0,135),.44);
  reveal(u-.23,1235,()=>head('Najdorf',78,0,132,amber,true),.53);
  reveal(u-.9,1185,()=>txt('1 – 0',948,0,82,cream,'r',420,'right',303,-2));
  credit('Amsterdam, 1978',1334);break
 }
 case 6:board(t,0);break;
 case 7:{
  fullplate(6,.48,.4,1626);mast('13 ŞUBAT 1982');
  fade(0,697,W,589,[[0,'#0d0a0800'],[.7,'#120e0d82'],[1,'#100e0d70']]);
  reveal(u,1064,()=>head('Anatoli Karpov',78,0,115,cream,false,'left',870));
  reveal(u-.25,1187,()=>head('Jan Timman',79,0,119,amber,true));
  reveal(u-.65,948,()=>stamp('BEŞİNCİ TUR',84,0,amber));
  reveal(t-32.51,1064,()=>{stamp('01',947,-14,cream,'right',37);stamp('02',947,108,amber,'right',37)},.37,25);
  credit('Karpov ve Timman, 1979',1304);
  break
 }
 case 8:board(t,1);break;
 case 9:{
  paint('#f2ac60');mast('MAR DEL PLATA',true);
  let names=['Najdorf','Panno','Karpov','Giardelli','García Palermo','Quinteros','Portisch','Franco Ocampos'];
  let show=[44.11,44.42,44.75,47.23,47.64,48.05,48.46,48.87];
  let count=show.filter(x=>x<=t).length;
  reveal(u,497,()=>{head(count+'/8',68,0,246,black);stamp('ÜST ÜSTE GALİBİYET',940,-31,black,'right',29,463)},.55,20);
  for(let i=0;i<8;i++)reveal(t-show[i],634+94*i,()=>{
    rule(83,-67,864,'#442b1870',1.7);
    stamp(('0'+(i+3)).slice(-2),85,-4,darktan,'left',26);
    txt(names[i],195,0,54,black,'r',430,'left',550,-.72);
    txt('+1',944,-2,45,black,'s',550,'right');
  },.28,23);
  break
 }
 case 10:{
  fullplate(3,.54,.5,1415);mast('13 TUR SONUNDA');
  reveal(u,952,()=>stamp('MAR DEL PLATA ŞAMPİYONU',82,0));
  reveal(u+.07,1111,()=>head('Jan Timman',77,0,145),.52);
  reveal(u-.25,1261,()=>head('9½ puan',77,0,147,amber,true),.61);
  credit('Amsterdam, 1978',1341);break
 }
 case 11:{
  reveal(u+.06,710,()=>{logo(0,cream,amber,172,2.65)},.39,22);
  reveal(u+.02,930,()=>{head('13 partinin analizi',540,0,89,cream,false,'center');txt('FM Nazmi Can Doğan',540,94,48,cream,'s',470,'center');},.39,19);
  reveal(u,1223,()=>head('satrancvs.com',540,0,99,amber,true,'center'),.38,21);
  break
 }
 }
 if(scene<11){if(scene!==2)subtitle(t,dark);blankframe(t,dark)}
 rect(0,0,W,H,grain);
 if([2,6,9].includes(scene)&&u<.14)layer(.43*(1-u/.14),()=>paint('#ffdfab'));
 if([1,3,5,7,8,10,11].includes(scene)&&u<.12)layer(.58*(1-u/.12),()=>paint(shadow));
 if(scene===11&&rem<.21)layer(sat(1-rem/.21),()=>paint(shadow));
}
function cacheKey(t){return String(round(30*t))}
function audit(){return {width:W,height:H,n:TL.length,pics:Object.keys(A).length,check:GAMES[1][2].san}}
function getframe(t,k){
 frame(t);
 if(k===1)return canvas.toDataURL('image/jpeg',.967).split(',')[1];
 preview.width=Math.round(W*k);preview.height=Math.round(H*k);pg.imageSmoothingQuality='high';pg.drawImage(canvas,0,0,preview.width,preview.height);return preview.toDataURL('image/jpeg',.94).split(',')[1]
}
