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
  const {databaseStats,databaseGame,databaseScores,searchDatabase}=await server.ssrLoadModule('/src/lib/okur-db.ts');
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
  const expire=key=>{data[key]=JSON.stringify({...JSON.parse(data[key]),time:0})};
  expire('svs1.db6.games/1');
  reply=empty(503);
  assert.equal((await databaseGame(1,signal)).database.cached,true);
  expire('svs1.db6.stats');
  reply=json({count:43,updated:'v2'});
  assert.equal((await databaseStats(signal)).count,43);
  assert.ok(!Object.keys(data).some(k=>k.includes('games/1')));
  reply=json({items:[row],more:false,padding:'x'.repeat(100000)});
  for(let i=0;i<11;i++)await searchDatabase({player:'Test'+i},signal);
  assert.ok(Object.entries(data).reduce((n,[k,v])=>n+k.length+v.length,0)<750000);
  assert.equal(data['svs1.saved'],'["/story/"]');
  console.log('Shared requests, cancellation, attribution, error handling, offline fallback and bounded cache passed');
} finally {
  globalThis.fetch=realFetch;
  delete globalThis.localStorage;
  await server.close();
}
