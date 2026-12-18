// Palavan · 1934. Share the Timman film's typefaces, drawing helpers and paper grain.
// Photographs are discrete archival stills. Movement is reserved for graphic elements.
const ink='#171512', ivory='#f6eede', copper='#a44a1e', red='#a32f1a', gold='#f8b85f';
const cuts=[0,4.87,10.66,14.02,18.96,22.61,27.42,50,54.02,57.95,60];

function captions(t,paper){
  const line=TL.find(([a,b])=>t>=a && t<b);
  if(!line)return;
  const [a,b,text]=line,lines=text.split('\n');
  layer(Math.min(1,(t-a)*20,(b-t)*18),()=>{
    lines.forEach((s,j)=>txt(s,513,lines.length===1?1483:1447+j*66,53,
      paper?ink:ivory,'s',545,'center',875,-.65));
  });
}
function footer(t,paper){
  rule(80,1584,877,paper?'#5a280e38':'#fdd7a938',2);
  rule(80,1583,877*sat(t/60),paper?copper:gold,4);
}
function drawArrow(x,y,x2,y2,width,color,v=1){
  const a=Math.atan2(y2-y,x2-x);
  const d=Math.hypot(y2-y,x2-x)*v;
  if(d<1)return;
  g.save();g.translate(x,y);g.rotate(a);g.fillStyle=color;
  const h=Math.min(d*.65,width*2.3);
  g.beginPath();
  for(const [i,j] of [[0,-.5],[d-h,-.5],[d-h,-1.45],[d,0],[d-h,1.45],[d-h,.5],[0,.5]])g.lineTo(i,j*width);
  g.closePath();g.fill();g.restore();
}
function piece(key,x,y,u,jump=0){
  g.save();g.shadowColor='#25100566';g.shadowOffsetY=4+jump*10;g.shadowBlur=6+jump*5;
  const s=u*(.875+.06*jump);
  g.drawImage(A[key],x+(u-s)/2,y+(u-s)/2-u*.12*jump,s,s);g.restore();
}
function title(t,poster){
  paint(shadow);
  const u=250,px=-66,py=157;
  g.save();
  g.translate(540,620);g.rotate(-.165);g.translate(-540,-620);
  for(let j=-2;j<5;j++)for(let i=-1;i<6;i++){
    rect(px+i*u,py+j*u,u+1,u+1,(i+j)%2?'#ad8458':'#553829');
  }
  rect(px+u,py,u,u,'#f6b356');rect(px+u*3,py+u*2,u,u,'#e4b579');
  drawArrow(px+3.17*u,py+2.16*u,px+1.84*u,py+.84*u,22,'#ffcc75',pop((t-.07)/.85));
  for(const [c,r,code] of [[0,1,'bP'],[1,0,'bR'],[2,2,'wR'],[3,2,'wB'],[0,3,'wK']])
    piece(code,px+c*u,py+r*u,u);
  g.restore();
  fade(0,0,W,1160,[[0,'#100c09f5'],[.22,'#0e0c0955'],[.43,'#0a070600'],[.57,'#130d0b13'],[.77,'#100d0cd9'],[1,shadow]]);
  rect(0,1158,W,762,shadow);mast('SATRANÇ TARİHİNDEN');
  reveal(t+.15,817,()=>stamp('ODESSA   /   1934',83,0,gold),.5,32);
  reveal(t+.12,962,()=>head('Selim Palavan’ın',74,0,132,ivory,false,'left',898));
  reveal(t-.03,1090,()=>head('unutamadığı',73,0,143,gold,true));
  reveal(t-.19,1221,()=>head('beraberlik',72,0,153,gold,true));
  if(poster) {
    rule(83,1327,132,gold,3);
    stamp('PALAVAN   –   EUWE',84,1420,ivory,'left',30);
    txt('Bir satranç öyküsü',83,1503,48,tan,'s',480);
  }
}
function Moscow(u){
  paint(ivory);mast('SOVYETLER BİRLİĞİ',true);
  reveal(u+.03,478,()=>head('Moskova',73,0,145,ink,false,'left',613),.49);
  reveal(u-.12,477,()=>head('1925',960,0,125,copper,true,'right',248));
  photo(1,0,548,W,626,.5,.5);
  txt('Frank Marshall  –  Richard Réti',80,1253,39,ink,'s',560,'left',865);
  txt('64 dergisi  ·  1925, sayı 21',81,1305,29,darktan,'s',460);
}
function champion(u){
  paint(shadow);
  photo(2,0,0,W,1233,.25,.24);
  fade(0,0,W,1234,[[0,'#0b0a09cb'],[.25,'#09080600'],[.58,'#100e0c00'],[.8,'#100e0cba'],[1,shadow]]);
  mast('MOSKOVA   /   1925');
  reveal(u,987,()=>head('José Raúl',78,0,124),.53);
  reveal(u-.13,1131,()=>head('Capablanca',74,0,155,gold,true,'left',875));
  credit('Harris & Ewing  ·  Library of Congress',1290);
}
function book(u){
  paint(ivory);mast('İLK KİTABI',true);
  g.save();g.translate(526,843);g.rotate(-.064);
  g.shadowBlur=58;g.shadowOffsetY=24;g.shadowOffsetX=17;g.shadowColor='#31190463';
  rect(-356,-503,712,1006,'#28150f');g.shadowBlur=0;g.shadowColor='transparent';
  rect(-347,-499,698,992,'#dfc9a3');
  for(let i=0;i<7;i++)rule(-331,476+i*2,677,'#7d64442d');
  rect(-362,-515,704,992,'#243830');rect(-341,-515,5,992,'#101d16');rect(-331,-515,3,992,'#fff6d127');
  g.strokeStyle='#cfaf73';g.lineWidth=2;g.strokeRect(-299,-465,601,891);
  stamp('J. R. CAPABLANCA',0,-347,'#e1c28c','center',27);
  rule(-83,-288,166,'#ccaa73');rule(-95,310,190,'#ccaa73');
  reveal(u-.12,-76,()=>head('Şatrancın',0,0,114,ivory,false,'center',560),.65);
  reveal(u-.34,42,()=>head('Esasları',0,0,116,'#e5bd79',true,'center',555));
  g.drawImage(A.wN,-70,123,140,140);g.restore();
  txt('Temsilî kapak',957,1370,25,darktan,'s',445,'right');
}
function odessa(u){
  paint(shadow);mast('BEYAZ TAŞLAR');
  g.save();g.beginPath();g.rect(77,314,880,547);g.clip();
  for(let i=0;i<6;i++)for(let j=0;j<4;j++)
    rect(77+165*i,314+165*j,165,165,(i+j)%2?'#755444':'#be966c');
  piece('wK',257,337,488);
  g.restore();
  reveal(u+.04,1022,()=>head('Odessa',73,0,155),.5);
  reveal(u-.22,1252,()=>head('1934',73,0,253,gold,true));
  reveal(u-.45,1234,()=>stamp('SELİM PALAVAN',945,0,ivory,'right',31,355));
}
function euwe(u){
  paint(shadow);photo(3,0,5,W,1240,.99,.79);
  fade(0,0,W,1246,[[0,'#0e0d0be0'],[.37,'#0e0d0b26'],[.69,'#0e0d0b05'],[.85,'#0e0d0b9a'],[1,shadow]]);
  mast('RAKİBİ');
  reveal(u+.12,1168,()=>head('Max Euwe',73,0,166,gold,true,'left',858));
  txt('Gözlüklü oyuncu Euwe  ·  Delft, 1935',83,1261,37,ivory,'s',510);
  txt('Fotobureau Gompers  /  Stadsarchief Delft',83,1315,28,tan,'s',425);
}
function game(t){
  paint(ivory);mast('ODESSA   /   1934',true);
  head('Palavan',80,337,89,ink,false,'left',331);
  head('–',442,332,71,copper,false,'center');
  head('Euwe',507,337,89,copper,true,'left',255);
  const remaining=Math.ceil(38-t);
  if(t>=34 && t<38){
    const phase=t%1;g.lineWidth=6;
    for(const [r,c] of [[1,'#e0c8a6'],[(38-t)/4,copper]]){
      g.strokeStyle=c;g.beginPath();g.arc(896,303,57,-Math.PI/2,Math.PI*2*r-Math.PI/2);g.stroke();
    }
    head(String(remaining),895,324,64+5*(1-pop(phase*4)),ink,false,'center');
  }
  if(t>=49)reveal(t-49,333,()=>head('½–½',958,0,81,copper,false,'right',174),.25,16);
  const u=103,x0=108,y0=405;
  const X=s=>x0+(s.charCodeAt(0)-97)*u,Y=s=>y0+(8-Number(s[1]))*u;
  let m=GAMES.filter(v=>t>=v.when-v.dur).at(-1)||GAMES[0];
  const k=smooth((t-m.when+m.dur)/m.dur);
  const hit=(s,c)=>rect(X(s),Y(s),u,u,c);
  g.save();g.shadowBlur=31;g.shadowOffsetY=11;g.shadowColor='#381e082e';rect(x0,y0,824,824,ink);g.restore();
  for(let j=0;j<8;j++)for(let i=0;i<8;i++){
    rect(x0+i*u,y0+j*u,u,u,(i+j)%2?'#a9876d':'#f9ecd4');
    if(!i)txt(String(8-j),x0-17,y0+j*u+60,28,darktan,'s',540,'right');
    if(j===7)txt('abcdefgh'[i],x0+i*u+u/2,y0+u*8+37,28,darktan,'s',540,'center');
  }
  if(t<37.98){
    layer(pop((t-27.94)/.48),()=>{hit('e6','#eabc68');hit('c8','#faae4c')});
    if(t>28.35 && t<33.9)drawArrow(X('e6')+21,Y('e6')+21,X('c8')+85,Y('c8')+85,11,'#8f3015df',pop((t-28.35)/.58));
  }else{
    layer(pop(k*4),()=>{hit(m.from,'#f8c977');hit(m.to,'#f6a040')});
    if(t>42.8&&t<44.68)layer(pop((t-42.8)/.3),()=>hit('b7','#fbb04e'));
    if(k===1&&m.san.endsWith('+'))hit(m.to==='c6'?'b5':'c5','#d5684d');
  }
  for(const man of m.men){
    if(man.square===m.from)continue;
    layer(man.square===m.to?1-smooth((k-.56)/.41):1,()=>piece(man.icon,X(man.square),Y(man.square),u));
  }
  const mover=m.men.find(v=>v.square===m.from);
  piece(mover.icon,mix(X(m.from),X(m.to),k),mix(Y(m.from),Y(m.to),k),u,Math.sin(k*Math.PI));
  const prev=GAMES.filter(m=>m.when<=t).at(-1);
  if(prev){
    const label=t>=49?'Berabere':prev.tr;
    head(label,519,1362,85,copper,true,'center');
  }else stamp('SİYAH OYNAR',519,1352,copper,'center',31);
  if(t>=34&&t<38.1)head('Kaleyi nereye oynarsınız?',518,1481,67,ink,false,'center',846);
  txt('Taşlar  /  Colin M. L. Burnett   ·   CC BY-SA 3.0',80,1646,25,darktan,'s',450);
}
function postcard(u){
  paint(shadow);mast('SÖYLEŞİ');
  photo(0,0,358,1080,665);
  reveal(u+.1,1170,()=>head('İstanbul, 1944',76,0,124,gold,true,'left',892));
  credit('Tokatlıyan Oteli  ·  Tarihsiz kartpostal',1293);
}
function quote(u){
  paint('#1a231d');mast('İSTANBUL   /   1944');
  head('“',62,780,351,gold,true);
  for (const [i,line] of ['Sanki o gün','dünyalar benim','olmuştu.”'].entries())
    reveal(u-.19*i,793+i*136,()=>head(line,76,0,122,i===1?gold:ivory,i===1,'left',894),.51,32);
  reveal(u-.84,1260,()=>{rule(82,-89,118,gold,3);stamp('SELİM PALAVAN',81,0,ivory,'left',32)});
  txt('Behiç Besler  ·  Türkiye Şatranç Mecmuası, Haziran 1944',81,1475,32,tan,'s',460,'left',878);
}
function closing(u){
  paint(shadow);reveal(u+.12,748,()=>logo(0,ivory,gold,167,2.74),.38,15);
  reveal(u+.06,976,()=>head('Söyleşinin tamamı',526,0,85,ivory,false,'center',885),.39,14);
  reveal(u,1100,()=>head('satrancvs.com',521,0,101,gold,true,'center'),.36,15);
  txt('Yapay seslendirme  ·  Piper Türkçe',528,1464,32,tan,'s',450,'center');
}
function picture(t,scale,poster){
  const i=cuts.findLastIndex(a=>a<=t),u=t-cuts[i],paper=[1,3,6].includes(i);
  [()=>title(t,poster),()=>Moscow(u),()=>champion(u),()=>book(u),()=>odessa(u),
    ()=>euwe(u),()=>game(t),()=>postcard(u),()=>quote(u),()=>closing(u)][i]();
  if(!poster && i<9){
    if(i!==8)captions(t,paper);
    footer(t,paper);
  }
  rect(0,0,W,H,grain);
  if(i>0&&u<.16)layer(.38*(1-u/.16),()=>paint(paper?ivory:shadow));
  if(t>59.73)layer((t-59.73)/.27,()=>paint(shadow));
  if(scale===1)return canvas.toDataURL('image/jpeg',.957).split(',')[1];
  preview.width=Math.round(W*scale);preview.height=Math.round(H*scale);
  pg.imageSmoothingQuality='high';pg.drawImage(canvas,0,0,preview.width,preview.height);
  return preview.toDataURL('image/jpeg',.94).split(',')[1];
}
