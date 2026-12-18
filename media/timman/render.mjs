import fs from 'node:fs';
import assert from 'node:assert/strict';
import {Chess, enter, publicRoot, story, photos} from '../render.mjs';
enter(import.meta.url);
const url="https://satrancvs.com/mar-del-plata-1982-jan-timman-ve-bir-zaferin-anatomisi/";
const imgRoot=publicRoot+"images/";
const albums=[5,4,1,6,null,2,3];
const tag=['Tilburg, 1979','Leeuwarden, 1979','Amsterdam, 1978','Karpov ve Timman, 1979','','Amsterdam, 1978','Amsterdam, 1978'];
const meta=(n)=>'<header><div class="logo"><img src="../favicon.svg">Satranç <i>vs.</i></div><div class="no">0'+n+'<i>/</i>07</div></header><footer><span>'+(n===5?'Taşlar  /  Colin M. L. Burnett  ·  CC BY-SA 3.0':'Arşiv  /  '+tag[n-1])+'</span><span class="'+(n===1?'hint':'series')+'">'+(n===1?'KAYDIR  ›':'MAR DEL PLATA  1982')+'</span></footer>';
const photo=(n,full=false)=>'<div class="'+(full?'full':'crop')+'"><img class="pic" src="'+imgRoot+photos[albums[n-1]]+'"></div>';
const archive=JSON.parse(fs.readFileSync('../../reader/web/src/data/archive-scores.json','utf8'));
let rec=archive.find(g=>g.pgn.includes('Mar del Plata')&&g.pgn.includes('[White "Karpov'));
const game=new Chess();game.loadPgn(rec.pgn);
assert.equal(game.history().at(-1),'Re4+');
assert.equal(game.fen(),'6k1/5p2/6p1/2pPp1Pp/2n1r3/2R5/8/4KB2 w - - 2 52');
assert(game.isCheck()&&!game.isCheckmate());
const board=game.board().flat().map((piece,k)=>{
 const row=k>>3,col=k%8,f='abcdefgh'[col],rank=8-row,coord=f+rank;
 const code=piece?piece.color+piece.type.toUpperCase():'';
 const c='cell'+((row+col)%2?' dark':'')+(coord==='e4'?' to':coord==='h4'?' from':'');
 return '<div data-id="'+coord+'" class="'+c+'">'+(code?'<img src="../../reader/web/public/chesspublica/pieces/'+code+'.png"/>':'')+(col===0?'<span class="coord rank">'+rank+'</span>':'')+(rank===1?'<span class="coord file">'+f+'</span>':'')+'</div>';
}).join('');
const content=`<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>Jan Timman’ın geri dönüşü | Satranç vs.</title><link rel="stylesheet" href="story.css"></head><body>
<section class="cover">
${meta(1)}${photo(1,true)}<div class="wash"></div>
<div class="margin lead"><div class="label">MAR DEL PLATA, 1982</div>
<h1>Jan Timman’ın<br><em>geri dönüşü</em></h1>
<p class="deck">İlk iki turda yarım puan.<br>Peki ya sonraki sekiz turda?</p></div>
</section>
<section class="arrival paper">
${meta(2)}
<div class="margin intro"><div class="label">8–9 ŞUBAT 1982</div><h2>İki tur, <em>yarım puan</em></h2></div>
${photo(2)}
<p class="margin copy">Timman, Madrid’de gece uçağına binerken öksürükten kıvranıyordu. Arjantin’de ilk turda Bent Larsen’e yenildi, ikinci turda Ulf Andersson’la berabere kaldı.</p>
</section>
<section class="wins">
${meta(3)}${photo(3)}<div class="wash"></div>
<div class="margin content"><div class="label">3. VE 4. TUR</div><h2>41. hamlede <em>mat</em></h2>
<p>Timman önce 71 yaşındaki Miguel Najdorf’u yendi. Sonraki turda Oscar Panno şahıyla f6’daki atı alınca Timman vezirini e5’e sürdü. Mat!</p></div>
</section>
<section class="versus">
${meta(4)}${photo(4,true)}<div class="wash"></div>
<div class="margin content"><div class="label">13 ŞUBAT 1982</div>
<h2>Sırada <em>Karpov</em> vardı</h2>
<p>Dünya sıralamasında Timman’ın önünde tek bir isim vardı. Beşinci turda karşısına beyaz taşlarla dünya şampiyonu Anatoli Karpov oturdu.</p></div>
</section>
<section class="paper ending">
${meta(5)}<div class="margin headline"><h2>51…<em>Ke4+</em></h2><div class="label">KARPOV – TIMMAN<br>5. TUR</div></div>
<div class="chess">${board}</div>
<p class="margin body">Timman kalesini h4’ten e4’e getirip şah çekti.<br><strong>Karpov oyunu terk etti.</strong></p>
</section>
<section class="run">
${meta(6)}${photo(6)}
<div class="margin big"><div class="label">3. TURDAN 10. TURA</div><h2>8<i>/</i>8</h2><p>Üst üste<br>sekiz galibiyet</p></div>
<p class="margin content">Lajos Portisch sadece yarım puan gerideydi. Timman dokuzuncu turda onu, onuncu turda da Zenón Franco Ocampos’u yendi.</p>
</section>
<section class="finish paper">
${meta(7)}${photo(7)}
<div class="margin content"><h2><em>9½ puanla</em> şampiyon</h2>
<p>İlk iki turda yarım puan alan Timman, 13 tur sonunda Karpov’u iki puan geride bıraktı.</p></div>
<div class="read">13 partiyi FM Nazmi Can Doğan’ın analizleriyle<br><a href="${url}">satrancvs.com’da oku</a></div>
</section>
</body></html>`;
await story(content,'timman');
