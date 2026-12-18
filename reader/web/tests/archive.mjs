import { browser, phone, errors, origin } from './setup.mjs';
import { expect } from '@playwright/test';
import { createServer } from 'vite';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { splitChunks } from '../src/lib/split-chunks.js';
import { analysisGames } from '../src/lib/game-targets.js';

const cover = 'mar-del-plata-1982-jan-timman-ve-bir-zaferin-anatomisi';
const article = 'at-ve-fil-satrancta-at-mi-daha-degerli-yoksa-fil-mi';
const archive = (slug) => origin+'/dizin/'+slug+'/?liste=arsiv';
const back = async p => assert.ok(await p.evaluate(() => window.svsBack()));
const inline = (p,name) => p.locator('a.game-mention').filter({hasText:name}).first();
const row = (p,name) => p.locator('.archive-row').filter({hasText:name}).first();
const fit = async p => assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),p.url());
const ready = async p => {
  await expect(p.locator('.archive-study pgn-study.cp-ready')).toHaveCount(1);
  await expect(p.locator('.position-link a')).toHaveAttribute('href', /^https:\/\/lichess.org\/analysis\//);
  await fit(p);
};
async function verifyScores(){
  const server=await createServer({configFile:false,optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null},appType:'custom'});
  try {
    const {parseScore,shortlist,fromPlayer,mentionsFor,resolveMention,queryForGame,bundled,lookupNames,
      samePlayers,autoOpen,hiddenConflict}=await server.ssrLoadModule('/src/lib/game-archive.ts');
    const records=JSON.parse(fs.readFileSync(new URL('../src/data/archive-scores.json',import.meta.url)));
    assert.equal(records.length,56);
    const unique=new Set();
    for (const {pgn,source} of records) {
      const q={white:pgn.match(/\[White "([^,"]+)/)[1],black:pgn.match(/\[Black "([^,"]+)/)[1]};
      const game=parseScore(q,pgn,source);
      assert.ok(game,source);
      unique.add(game.id);
      assert.equal(shortlist([game,game]).length,1);
      assert.equal(parseScore({...q,year:1700},pgn,source),null);
      assert.equal(parseScore({...q,white:'No such name'},pgn,source),null);
      assert.match(source,/^https:\/\/(historicchessgames\.com|lichess\.org|explorer\.lichess\.org|www\.pgnmentor\.com)\//);
    }
    assert.equal(unique.size,records.length);
    const root=new URL('../src/content/',import.meta.url);
    const pages=fs.readdirSync(root,{recursive:true}).filter(n=>n.endsWith('.md')).map(name=>
      ({name,chunks:splitChunks(fs.readFileSync(new URL(name,root),'utf8'))}));
    const refs=pages.flatMap(a=>mentionsFor(a)).map(resolveMention);
    assert.equal(refs.length,44);
    const forWhite=name=>shortlist(bundled(refs.find(q=>q.white===name)));
    assert.equal(refs.filter(q=>shortlist(bundled(q)).length).length,28);
    for(const name of ['Cooper','Gelfand']){
      const ref=refs.find(q=>q.white===name);
      assert.deepEqual(bundled(ref),[],'Diagram has the wrong active side');
      assert.equal(hiddenConflict(ref),'position');
      const corrected={...ref,fen:ref.fen.replace(' w ',' b ')};
      assert.ok(bundled(corrected)[0].ply);
    }
    assert.equal(forWhite('Kasparov')[0].ply,23);
    assert.equal(forWhite('Karpov')[0].ply,30);
    assert.equal(forWhite('Carlsen')[0].site,'Bilbao ESP');
    assert.equal(forWhite('Spielmann')[0].ply,42);
    assert.equal(forWhite('Doğan').length,0);
    const timman=pages.find(a=>a.name==='mar-del-plata-1982.md');
    const scores=analysisGames(timman.chunks).map(g=>shortlist(bundled(queryForGame(timman.chunks,g))));
    assert.equal(scores.length,13);
    assert.ok(scores.every(s=>s.length===1 && s[0].ply>0 && s[0].site==='Mar del Plata'));
    const q={white:'Alpha',black:'Beta',year:2025};
    const sample='[Event "Test"]\n[White "Alpha"]\n[Black "Beta"]\n[Date "2025.01.01"]\n[Result "1-0"]\n\n1.e4 {<img onerror=alert(1)>} e5 (1... c5) 2.Nf3 1-0';
    assert.equal(parseScore(q,sample,'').chunks[1],'1. e4 e5 2. Nf3 1-0');
    for(const bad of ['Qxg8','<script>','e9','{','(','Nf3 1-0 0-1'])assert.equal(parseScore(q,sample.replace('Nf3',bad),''),null);
    assert.equal(parseScore({...q,date:'2025.03.01'},sample,''),null);
    assert.equal(parseScore(q,sample.replace('[White "Alpha"]','[White "Alpha"]\n[White "Other"]'),''),null);
    const board='rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2';
    const lookup=fen=>parseScore({...q,fen},sample,'');
    assert.equal(lookup(board).ply,3);
    assert.equal(lookup(board.replace(' b ',' w ')),null);
    assert.equal(lookup(board.replace('KQkq','Kq')),null);
    assert.equal(lookup(board.replace('KQkq','-')),null);
    assert.equal(parseScore({...q,fen:board.replace('KQkq','-'),diagram:true},sample,'').ply,3);
    assert.equal(lookup(board.replace(' - ',' e3 ')),null);
    assert.equal(lookup(board.replace('1 2','0 1')).ply,3);
    assert.deepEqual(lookupNames('Grünfeld'),['Grünfeld','Gruenfeld']);
    assert.deepEqual(lookupNames('Li Chao2'),['Li Chao2','Li Chao']);
    assert.deepEqual(lookupNames('Anderssen'),['Anderssen']);
    assert.ok(samePlayers({white:'Jussupow',black:'Grünfeld'},'Artur Yusupov','Gruenfeld, Ernst'));
    assert.ok(samePlayers({white:'Doğan',black:'Koç'},'Dogan, Nazmi Can','Koc, Derya'));
    assert.equal(samePlayers({white:'Anderssen',black:'Grünfeld'},'Andersson, Ulf','Gruenfeld, Ernst'),false);
    assert.equal(samePlayers({white:'Lasker',whiteGiven:'Emanuel',black:'Thomas'},'Lasker, Edward','Thomas'),false);
    assert.ok(samePlayers({white:'Lasker',whiteGiven:'Emanuel',black:'Thomas'},'Lasker, E.','Thomas'));
    const bare=parseScore(q,sample,'');
    assert.equal(autoOpen(q,[bare]),false);
    for(const event of ['Open','World Championship','Chess Masters 2025']){
      const query={...q,event};
      const game=parseScore(query,sample.replace('Test',event),'');
      assert.equal(autoOpen(query,[game]),false);
    }
    const uk={...q,event:'Londra'};
    const localized=parseScore(uk,sample.replace('Test','London'),'');
    assert.equal(autoOpen(uk,[localized]),true);
    assert.equal(autoOpen(uk,[{...localized,database:{partial:true}}]),false);
    assert.equal(autoOpen({...uk,unordered:true},[localized]),false);
    const extra=parseScore(q,sample.replace('Alpha','Alpha, Anna').replace('Beta','Beta, Bela'),'');
    assert.equal(shortlist([bare,extra]).length,1);
    assert.equal(shortlist([bare,parseScore(q,sample.replace('01.01','01.02'),'')]).length,2);
    assert.equal((await fromPlayer(q,sample,'../path',new AbortController().signal)).length,0);
    console.log('56 scores replayed, 28 citations and all 13 cover games matched. Two incorrect turns hidden. Aliases, names, duplicate records and precise positions checked.');
  } finally {await server.close();}
}
async function reader(width){
  const p=await phone(width,844);
  p.setDefaultTimeout(10000);
  await p.goto(origin+'/1944-yilindan-selim-palavan-kimdir/');
  const mention=inline(p,'Alekhine ile');
  await mention.tap();
  const cards=p.locator('.candidate');
  await expect(cards).toHaveCount(2);
  await expect(cards.locator('b')).toHaveText(['0–1','½–½']);
  await expect(cards.locator('strong')).toHaveText([/^Alexander Alekhine/,/^Emanuel Lasker/]);
  await fit(p);
  await cards.first().tap();
  await ready(p);
  await expect(p.locator('.archive-credit')).toHaveAttribute('href',/historicchessgames.com\/games\/new-york-1924-alekhine-lasker/);
  const analysis=p.locator('.position-link a');
  const start=await analysis.getAttribute('href');
  await p.locator('.pgn-move[data-ply="6"]').first().tap();
  await expect(analysis).not.toHaveAttribute('href',start);
  await p.locator('.archive-outcome a').tap();
  await expect(cards).toHaveCount(2);
  await cards.last().tap();
  await ready(p);
  await expect(p.locator('.match-head h1')).toContainText('Emanuel Lasker – Alexander');
  await back(p);
  await expect(cards).toHaveCount(2);
  await back(p);
  await expect(mention).toBeInViewport();
  console.log(width+'px • ambiguous choices, position link, back to passage');
  await p.goto(origin+'/satranca-ilk-adim/7-mat-temalari/');
  await expect(p.locator('a.game-mention')).toHaveCount(18);
  await inline(p,'Grischuk').tap();
  await ready(p);
  await expect(analysis).toHaveAttribute('href',/3r3k\/1p1b1Qbp\/1n2B1p1\/p5N1\/Pq6\/8\/1P4PP\/R6K/);
  await expect(p.locator('.archive-credit')).toHaveAttribute('href',/pgnmentor.com\/players\/Grischuk/);
  await p.goto(origin+'/aronian-degismeli-caro-kann-dersi/#none');
  await inline(p,'Keymer, Vincent').tap();
  await ready(p);
  await expect(p.locator('.archive-outcome')).toContainText('Konum eşleşti');
  await expect(p.locator('.archive-credit')).toHaveAttribute('href',/lichess.org\/broadcast\/.*JNQVLNZr/);
  await p.goto(archive(cover));
  await row(p,'Karpov – Timman').tap();
  await ready(p);
  await expect(p.locator('.match-head')).toContainText('Plovdiv');
  await expect(p.locator('.archive-credit')).toHaveAttribute('href',/masters\/pgn\/rgbmOh0F/);
  await p.goto(archive('karlsruhe-ve-yol-ayrimlari'));
  await row(p,'Carlsen').tap();
  await ready(p);
  await expect(p.locator('.match-head')).toContainText('Bilbao');
  await p.goto(archive(article));
  await row(p,'Kasparov').tap();
  await ready(p);
  await expect(p.locator('.match-head')).toContainText('Vilnius');
  await expect(p.locator('.archive-outcome')).toContainText('Konum eşleşti');
  await fit(p);
  await p.close();
  console.log(width+'px • diagram, annotation, named event, exact archive positions');
}
// Separate fixtures from bundled historical records so only these lookups use
// the network simulation, even as more real scores become available offline.
async function fixture(p,slug,markdown){
  const articles=[{id:'kapak',slug,markdown,title:'Test',issue:1,date:'2026',author:'Test'}];
  await p.route('**/reader-catalog.json',r=>r.fulfill({json:{revision:'archive-test',articles}}));
}
async function simulatedMasters(){
  const p=await phone(390,800);
  // Mar del Plata, round 5. Synthetic record ID and abbreviated PGN for transport tests.
  const score='[Event "Mar del Plata"]\n[Site "Mar del Plata"]\n[Date "1982.02.13"]\n[White "Karpov, Anatoly"]\n[Black "Timman, Jan"]\n[Result "0-1"]\n\n1.e4 c5 2.Nf3 e6 3.d4 cxd4 4.Nxd4 Nf6 5.Nc3 d6 6.g4 h6 7.Rg1 Be7 8.Be3 Nc6 9.Be2 a6 10.Qd2 Nxd4 11.Qxd4 e5 0-1';
  await fixture(p,cover,score.replace('[Date "1982.', '[Round "5"]\n[Date "1981.'));
  const paths=[];
  await p.route('**/archive-data/**',async r=>{
    const req=r.request(), url=new URL(req.url());
    if(url.pathname.startsWith('/archive-data/db/'))return r.fallback();
    paths.push([url,req.headers()['x-okur-archive']]);
    if(url.pathname==='/archive-data/masters')return r.fulfill({json:[
      {year:1981,white:'Karpov',black:'Others',id:'SkipThis'},
      {year:1981,white:'Karpov, Anatoly',black:'Timman, Jan',id:'Test1982'}
    ]});
    return r.fulfill({contentType:'text/plain',body:score.replace('1982.', '1981.')});
  });
  await p.goto(origin+'/oyun/'+cover+'/oyun-5/');
  await p.locator('.match-archive').tap();
  await ready(p);
  await expect(p.locator('.archive-outcome')).toContainText('Konum eşleşti');
  assert.deepEqual(paths.map(([u,h])=>[u.pathname,h]),[['/archive-data/masters','1'],['/archive-data/score/Test1982','1']]);
  assert.deepEqual([...paths[0][0].searchParams.keys()],['fen','year']);
  assert.equal(paths[0][0].searchParams.get('year'),'1981');
  await p.close();
  console.log('Position and year lookup, player name filter, move validation and board passed.');
}
async function datedMeetings(){
  const p=await phone(320,680);
  const source='**Kasparov – Karpov**, *Seville 12.10.1987*; **Kasparov – Karpov**, *Seville 14.10.1987*.';
  await fixture(p,article,source);
  await p.evaluate(()=>localStorage.setItem('svs1.autoGames','false'));
  await p.goto(origin+'/'+article+'/');
  const links=p.locator('a.game-mention');
  await expect(links).toHaveCount(2);
  const refs=await links.evaluateAll(nodes=>nodes.map(n=>n.href));
  assert.notEqual(refs[0],refs[1]);
  await p.goto(archive(article));
  for(const [i,date] of ['12.10.1987','14.10.1987'].entries()){
    const item=row(p,date);
    assert.equal(await item.evaluate(n=>n.href),refs[i]);
  }
  await p.close();
  console.log('Two same-year meetings linked to distinct dated entries across Markdown formatting.');
}
async function simulatedArchive(){
  const p=await phone(360,800);
  await fixture(p,article,'Kasparov – Smyslov, 1-0, Test 1984.\n\nLasker – Chigorin, Test 1894.');
  // Deliberately synthetic search response. Never included in the installation.
  const hits = Array.from({length:6},(_,i)=>
    '[Event "Test"]\n[Site "Fixture"]\n[White "Kasparov"]\n[Black "Smyslov"]\n[Round "'+(i+1)+'"]\n[Date "1984.01.0'+(i+1)+'"]\n[Result "1-0"]\n\n1. '+['e4','d4','Nf3','c4','b3','a4'][i]+' d5 1-0').join('\n\n');
  const requests=[];
  await p.route('**/archive-data/**',async r=>{
    const req=r.request();
    if(new URL(req.url()).pathname.startsWith('/archive-data/db/'))return r.fallback();
    requests.push([new URL(req.url()).pathname,req.headers()['x-okur-archive']]);
    if(requests.length===1)return r.fulfill({status:202,body:''});
    return r.fulfill({contentType:'text/plain',body:hits});
  });
  await p.goto(archive(article));
  assert.deepEqual(requests,[]);
  await row(p,'Kasparov').tap();
  await expect(p.locator('.candidate')).toHaveCount(4);
  assert.deepEqual(requests,[['/archive-data/players/Kasparov','1'],['/archive-data/players/Kasparov','1']]);
  await p.getByText('Sonraki',{exact:true}).tap();
  await expect(p.locator('.candidate')).toHaveCount(2);
  await p.locator('.candidate').first().tap();
  await ready(p);
  await expect(p.locator('.archive-credit')).toHaveAttribute('href',/players\/Kasparov\//);
  await back(p);
  await expect(p.locator('.candidate')).toHaveCount(2);
  await p.goto(archive(article));
  await row(p,'Lasker').tap();
  await expect(p.locator('.archive-status')).toContainText('bulunamadı');
  await expect(p.locator('.archive-study')).toHaveCount(0);
  await p.getByText('Yeniden ara').tap();
  await expect(p.locator('.archive-status')).toContainText('bulunamadı');
  await p.close();
  console.log('Archive polls, source, four-per-page selection, no match and retry passed.');
}
try{
  await verifyScores();
  for(const width of [390,320])await reader(width);
  await simulatedArchive();
  await simulatedMasters();
  await datedMeetings();
  assert.deepEqual([...errors],[]);
}finally{
  if(errors.size)console.log([...errors].slice(0,5));
  await browser.close();
}
