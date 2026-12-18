import assert from 'node:assert/strict';
import {createServer} from 'vite';

const server=await createServer({configFile:false,optimizeDeps:{noDiscovery:true,include:[]},
  server:{middlewareMode:true,watch:null},appType:'custom'});
const data=Object.create(null);
const storage={getItem(k){return this[k]??null}, setItem(k,v){this[k]=String(v)}, removeItem(k){delete this[k]}};
Object.setPrototypeOf(data,storage);
Object.defineProperty(globalThis,'localStorage',{value:data,configurable:true});
const realFetch=globalThis.fetch;
try {
  const {databaseStats,databaseGame,databaseScores,searchDatabase,
    databaseStorage,setDatabaseCacheLimit,clearDatabaseCache}=await server.ssrLoadModule('/src/lib/okur-db.ts');
  const ctl=new AbortController(), signal=ctl.signal;
  const row={id:1,white:'Test, A',black:'Example, B',round:'4',date:'2024.05.18',year:2024,
    result:'1-0',event:'Sample',site:'',eco:'C00',source:'© Lichess · Broadcasts',
    source_url:'https://lichess.org/broadcast/sample/round-4/Example1/Example2',
    license:'CC BY-SA 4.0',license_url:'https://creativecommons.org/licenses/by-sa/4.0/'};
  const tags={Event:row.event,Site:'?',Date:row.date,Round:row.round,White:row.white,Black:row.black,
    Result:row.result,Source:row.source,SourceURL:row.source_url,License:row.license_url};
  const pgn=Object.entries(tags).map(([k,v])=>'['+k+' "'+v+'"]').join('\n')+'\n\n1. e4 e6 2. d4 d5 1-0';
  const q={white:'Test',black:'Example',year:2024,id:'m-test',label:''};
  let calls=0, reply;
  globalThis.fetch=async(path,init)=>{
    assert.ok(path.startsWith('/archive-data/db/'));
    assert.equal(init.headers['X-Okur-Archive'],'1');
    calls++;
    return reply();
  };
  const empty=code=>()=>new Response('',{status:code});
  const json=value=>()=>Response.json(value);
  reply=json({count:42,updated:'v1'});
  assert.equal((await databaseStats(signal)).count,42);
  data['svs1.saved']='["/story/"]';
  reply=()=>new Response(pgn);
  const article=new AbortController();
  const first=databaseScores(q,article.signal);
  const second=databaseScores(q,signal);
  article.abort();
  await assert.rejects(first,{name:'AbortError'});
  const scores=await second;
  assert.equal(calls,2,'a tap must reuse a pending prefetch');
  assert.equal(scores[0].database.license,row.license);
  for(const text of [scores[0].chunks[0],scores[0].database.pgn]){
    assert.ok(text.includes(row.source_url) && text.includes(row.license_url));
  }
  reply=empty(404);
  assert.deepEqual(await databaseScores({...q,year:2012},signal),[]);
  await assert.rejects(databaseGame(1,signal),{status:404});
  reply=empty(429);
  await assert.rejects(searchDatabase({player:'Other'},signal),{status:429});
  reply=empty(503);
  await assert.rejects(databaseGame(1,signal),{status:503});
  reply=json({...row,pgn,white:'Unexpected'});
  await assert.rejects(databaseGame(1,signal),{status:422});
  reply=json({...row,pgn:pgn.replace(row.source_url,'https://example.org/'),source_url:'https://example.org/'});
  await assert.rejects(databaseGame(1,signal),{status:422});
  assert.ok(!Object.keys(data).some(k=>k.includes('games/1')));
  reply=json({...row,pgn});
  assert.equal((await databaseGame(1,signal)).database.cached,false);
  assert.deepEqual(databaseStorage().games,[{id:1,white:row.white,black:row.black,
    event:row.event,year:row.year,date:row.date,round:row.round}]);
  assert.equal(databaseStorage().searches,2,'both mention queries are cached');
  const expire=key=>{data[key]=JSON.stringify({...JSON.parse(data[key]),time:0})};
  expire('svs1.db6.games/1');
  const before=calls;
  assert.equal((await databaseGame(1,signal,false,true)).database.cached,true);
  assert.equal(calls,before,'even an expired game opens directly from offline storage');
  reply=empty(503);
  assert.equal((await databaseGame(1,signal)).database.cached,true);
  expire('svs1.db6.stats');
  reply=json({count:43,updated:'v2'});
  assert.equal((await databaseStats(signal)).count,43);
  assert.ok(!Object.keys(data).some(k=>k.includes('games/1')));
  reply=json({items:[row],more:false,padding:'x'.repeat(100000)});
  for(let i=0;i<11;i++)await searchDatabase({player:'Test'+i},signal);
  assert.ok(Object.entries(data).reduce((n,[k,v])=>n+k.length+v.length,0)<750000);
  assert.equal(databaseStorage().limit,1_500_000);
  const keep={'svs1.saved':'["/story/"]','svs1.position./story/':'{"leaf":7}','svs1.magazine':'abc','svs1.db6.other':'kept'};
  Object.assign(data,keep);
  assert.throws(()=>setDatabaseCacheLimit(0),RangeError);
  setDatabaseCacheLimit(3_000_000);
  for(let i=11;i<21;i++)await searchDatabase({player:'Test'+i},signal);
  assert.ok(databaseStorage().used>1_500_000 && databaseStorage().used<=3_000_000);
  const latest='svs1.db6.search?player=Test20';
  data[latest]=JSON.stringify({...JSON.parse(data[latest]),time:Date.now()+1});
  setDatabaseCacheLimit(1_500_000);
  assert.ok(databaseStorage().used<=1_500_000);
  assert.ok(data[latest],'shrinking the limit keeps the most recent entries');
  setDatabaseCacheLimit(6_000_000);
  data['svs1.db6.games/3']='broken';
  assert.deepEqual(databaseStorage().games,[]);
  let finishOld,finishNew,clears=0;
  globalThis.window=new EventTarget();
  window.addEventListener('okur-db-cleared',()=>clears++);
  reply=()=>new Promise(resolve=>{finishOld=resolve;});
  const pending=databaseGame(1,signal);
  clearDatabaseCache();
  assert.equal(clears,1);
  assert.deepEqual(databaseStorage(),{used:0,limit:6_000_000,games:[],searches:0});
  reply=()=>new Promise(resolve=>{finishNew=resolve;});
  const fresh=databaseGame(1,signal);
  finishOld(json({...row,pgn})());
  await assert.rejects(pending,{name:'AbortError'});
  assert.equal(databaseStorage().used,0,'a pending download must not undo a clear');
  const after=calls;
  const joined=databaseGame(1,signal);
  assert.equal(calls,after,'the old download must not remove the replacement request');
  finishNew(json({...row,pgn})());
  await Promise.all([fresh,joined]);
  assert.equal(databaseStorage().games.length,1);
  // Appending a verified edition keeps old game IDs and invalidates previous misses.
  reply=json({count:42,updated:'base'});
  await databaseStats(signal);
  reply=empty(404);
  await databaseScores({...q,year:2013},signal);
  assert.equal(databaseStorage().searches,1);
  const added={...row,id:43,source:'Based on Gaby © Yosha Iglesias, gaby.tribychess.org',
    source_url:'https://gaby.tribychess.org/',original_source:'Lumbra/Independent Collection',
    date:'2013.11.13', year:2013,license:'CC BY-NC 4.0',
    license_url:'https://creativecommons.org/licenses/by-nc/4.0/'};
  reply=json({count:44,updated:'extended',parent:'base',first_new:43,sources:[{url:added.source_url,count:2}]});
  assert.equal((await databaseStats(signal)).added,2);
  assert.equal(databaseStorage().games.length,1);
  assert.equal(databaseStorage().searches,0);
  const updated=pgn.replace(row.source_url,added.source_url).replace(row.source,added.source)
    .replace(row.date,added.date).replace(row.license_url,added.license_url)
    .replace('\n\n','\n[OriginalSource "'+added.original_source+'"]\n\n');
  reply=json({...added,pgn:updated,original_source:'Wrong'});
  await assert.rejects(databaseGame(43,signal),{status:422});
  reply=json({...added,pgn:updated.replace('by-nc/','by-sa/')});
  await assert.rejects(databaseGame(43,signal),{status:422});
  reply=json({...added,pgn:updated});
  const otb=await databaseGame(43,signal);
  for(const text of [otb.chunks[0],otb.database.pgn]){
    assert.ok([added.original_source,added.source,added.source_url,added.license_url].every(v=>text.includes(v)));
  }
  let tries=0;
  const alt=updated.replace('Test, A','Gruenfeld, A');
  reply=()=>++tries===1?empty(404)():new Response(alt);
  const pairing={...q,white:'Grünfeld',year:2013};
  assert.equal((await databaseScores(pairing,signal)).length,1);
  assert.equal(tries,2);
  const conflict={...pairing,fen:'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR b KQkq - 0 1',diagram:true};
  tries=0;
  reply=()=>{tries++;return new Response(alt);};
  assert.deepEqual(await databaseScores(conflict,signal,true),[]);
  assert.equal(tries,1,'never retry an alias to work around a diagram conflict');
  const title={...added,id:44,source:added.source+' · Lichess',source_url:added.source_url+'methods/',
    license:row.license,license_url:row.license_url,original_source:'Lichess'};
  const entitled=updated.replace(added.source,title.source).replace(added.source_url,title.source_url)
    .replace(added.original_source,title.original_source).replace(added.license_url,title.license_url);
  reply=json({...title,pgn:entitled.replace('/by-sa/','/by-nc/')});
  await assert.rejects(databaseGame(44,signal),{status:422});
  reply=json({...title,pgn:entitled});
  const championship=await databaseGame(44,signal);
  assert.equal(championship.database.license,'CC BY-SA 4.0');
  assert.ok(championship.database.pgn.includes('[OriginalSource "Lichess"]'));
  assert.ok(championship.database.pgn.includes(title.source_url));
  clearDatabaseCache();
  for(const [key,value] of Object.entries(keep))assert.equal(data[key],value);
  console.log('Shared requests, cancellation, source validation, stable IDs, spelling fallback, conflicts, offline access and cache limits passed');
} finally {
  delete globalThis.window;
  globalThis.fetch=realFetch;
  delete globalThis.localStorage;
  await server.close();
}
