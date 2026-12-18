import assert from 'node:assert/strict';
import {Chess, enter, publicRoot, story} from '../render.mjs';
enter(import.meta.url);
const url="https://satrancvs.com/1944-yilindan-selim-palavan-kimdir/";
const site=publicRoot;
const alt=process.argv.includes('alt');
const photos=[alt?'Tokatliyan.jpg':site+'images/selim-palavan.jpg','F_Marshall_R_Reti_1925.JPG',site+'images/Capablanca.jpg','Max_Euwe_in_Phoenix.jpg',null,null,'Tokatliyan.jpg'];
const tag=[alt?'Tokatlıyan Oteli, İstanbul':'Selim Palavan   /   © İstanbul Satranç Derneği','Marshall – Réti   /   Moskova, 1925','José Raúl Capablanca   /   Harris & Ewing','Sağda gözlüklü oyuncu Max Euwe   /   Delft, 1935','Taşlar   /   Colin M. L. Burnett  ·  CC BY-SA 3.0','Taşlar   /   Colin M. L. Burnett  ·  CC BY-SA 3.0','Tokatlıyan Oteli   /   Eski İstanbul kartpostalı'];
const meta=(n)=>'<header><div class="logo"><img src="../favicon.svg">Satranç <i>vs.</i></div><div class="no">0'+n+'<i>/</i>07</div></header><footer><span>'+tag[n-1]+'</span><span class="'+(n===1?'hint':'series')+'">'+(n===1?'KAYDIR  ›':'SELİM PALAVAN')+'</span></footer>';
const photo=(n,full=false)=>'<div class="'+(full?'full':'crop')+'"><img class="pic" src="'+photos[n-1]+'"></div>';
const chess=new Chess('2r5/1p6/3RB1nk/1K6/7P/3P3P/8/8 b - - 0 1');
function board(highlight,small=false){
 return '<div class="chess">'+chess.board().flat().map((piece,k)=>{
 const row=k>>3,col=k%8,f='abcdefgh'[col],rank=8-row,coord=f+rank;
 const code=piece?piece.color+piece.type.toUpperCase():'';
 const c='cell'+((row+col)%2?' dark':'')+(coord===highlight[1]?' to':coord===highlight[0]?' from':'');
 return '<div data-id="'+coord+'" class="'+c+'">'+(code?'<img src="'+site+'chesspublica/pieces/'+code+'.png"/>':'')+(col===0?'<span class="coord rank">'+rank+'</span>':'')+(rank===1?'<span class="coord file">'+f+'</span>':'')+'</div>';
 }).join('')+'</div>';
}
const first=board(['e6','c8']);
assert.equal(chess.move('Rc6').to,'c6');
const second=board(['c8','c6'],true);
for (const m of ['Rxc6','bxc6+','Kc5','Nf4','Bf5','Nxd3+','Bxd3'])assert.ok(chess.move(m));
const title='Selim Palavan’ın unutamadığı beraberlik';
const content=`<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>${title} | Satranç vs.</title><link rel="stylesheet" href="palavan.css"></head><body>
<section class="cover ${alt?'alt':''}">
${meta(1)}${photo(1,true)}<div class="wash"></div>
<div class="margin lead"><div class="label">ODESSA, 1934</div>
<h1>Selim Palavan’ın<br><em>unutamadığı<br>beraberlik</em></h1>
<p class="deck">İlk satranç kitabını alalı dokuz yıl olmuştu.<br>Karşısında Max Euwe vardı.</p></div>
</section>
<section class="arrival paper">
${meta(2)}
<div class="margin intro"><div class="label">MOSKOVA, 1925</div><h2>Bir <em>seyirci</em> vardı</h2></div>
${photo(2)}
<p class="margin copy">Lasker, Capablanca, Rubinstein… Palavan turnuvayı izliyordu ama tahtada olup biteni anlayamıyordu. Merak edip bir satranç kitabı aldı.</p>
</section>
<section class="wins">
${meta(3)}${photo(3)}<div class="wash"></div>
<div class="margin content"><div class="label">İLK KİTABI</div><h2><em>Şatrancın</em> Esasları</h2>
<p>Kitabın yazarı, Moskova’da izlediği Capablanca’ydı. Palavan yaklaşık iki yılda ikinci kategoriye, 1928’de de birinci kategoriye yükseldi.</p></div>
</section>
<section class="versus">
${meta(4)}${photo(4,true)}<div class="wash"></div>
<div class="margin content"><div class="label">ODESSA, 1934</div>
<h2>Dokuz yıl <em>sonra</em></h2>
<p>Bu kez Palavan beyaz taşların başındaydı. Karşısında bir yıl sonra dünya şampiyonu olacak Max Euwe oturuyordu.</p></div>
</section>
<section class="paper ending">
${meta(5)}<div class="margin headline"><h2>Sıra <em>Euwe’de</em></h2><div class="label">PALAVAN – EUWE<br>ODESSA, 1934</div></div>
${first}
<p class="margin body">Palavan’ın fili c8’deki kaleye saldırıyor.<br><strong>Siz kaleyi nereye oynardınız?</strong></p>
</section>
<section class="run">
${meta(6)}${second}
<div class="margin big"><div class="label">EUWE’NİN YANITI</div><h2>Kc6!!</h2><p>Palavan kaleyi aldı. Euwe, b7’deki piyonuyla geri alıp şah çekti.</p></div>
<div class="margin reply"><p>Oyun birkaç hamle sonra berabere bitti. Palavan o günü yıllar sonra şöyle anlattı.</p><h2>“Sanki o gün dünyalar<br><em>benim olmuştu.”</em></h2></div>
</section>
<section class="finish paper">
${meta(7)}${photo(7)}
<div class="margin content"><div class="label">İSTANBUL, 1944</div><h2>Bu kez <em>yazar</em> oydu</h2>
<p>Palavan’ın ilk kitabı <i>Modern Satranç</i> yayımlandı. Aynı yıl Behiç Besler, onu Tokatlıyan Oteli’nde satranç tahtasının başında buldu.</p></div>
<div class="read">Türkiye Şatranç Mecmuası’ndaki söyleşiyi<br><a href="${url}">satrancvs.com’da oku</a></div>
</section>
</body></html>`;
const name=alt?'alt':'palavan';
await story(content,name,alt);
