import {lookupNames, parseScore, type Query, type Score} from './game-archive';

export type DatabaseFilters = {
  player?:string; opponent?:string; year?:string; event?:string; eco?:string;
  limit?:number; offset?:number;
};
type Row = {
  id:number; white:string; black:string; event:string; site:string; date:string;
  year:number; round:string; eco:string; result:string; source:string;
};
type Detail = Row & {pgn:string; source_url:string; original_source?:string; license:string; license_url:string};
const prefix='svs1.db6.';
const limitKey='svs1.archiveLimit';
// Decimal bytes, estimated as two bytes per UTF-16 code unit (including keys).
export const databaseCacheLimits=[1_500_000,3_000_000,6_000_000];
const hour=3600000;
const week=168*hour;
const active=new Map<string,Promise<string>>();
let generation=0;
const failure=(status:number)=>Object.assign(new Error('Archive request failed'),{status});
const pause=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms));
function check(signal:AbortSignal,started=generation) {
  if(signal.aborted || started!==generation)throw new DOMException('Cancelled','AbortError');
}
type Entry={time:number;body:string};
function readEntry(path:string):Entry|undefined {
  try {
    const entry=JSON.parse(localStorage.getItem(prefix+path)||'null');
    if(typeof entry?.body==='string' && Number.isFinite(entry.time))return entry;
  }catch{/* Expired or unavailable WebView storage. */}
}
function cacheLimit(){
  const limit=Number(localStorage.getItem(limitKey));
  return databaseCacheLimits.includes(limit)?limit:databaseCacheLimits[0];
}
function cacheKeys(){
  return Object.keys(localStorage).filter(key=>key.startsWith(prefix) &&
    /^(stats$|games\/\d+$|search\?|export\.pgn\?)/.test(key.slice(prefix.length)));
}
function cacheEntries(except?:string){
  return cacheKeys().filter(key=>key!==except).map(key=>{
    const raw=localStorage.getItem(key)||'';
    const time=Number(raw.match(/^\{"time":(\d+)/)?.[1])||0;
    return {key,time,size:2*(key.length+raw.length)};
  }).sort((a,b)=>a.time-b.time);
}
function trimCache(remaining:number,except?:string){
  const entries=cacheEntries(except);
  let total=entries.reduce((n,e)=>n+e.size,0);
  for(const e of entries){
    if(total<=remaining)break;
    localStorage.removeItem(e.key);
    total-=e.size;
  }
}
function notify(event='okur-db-changed'){
  if(typeof window!=='undefined')window.dispatchEvent(new Event(event));
}
export function databaseStorage(){
  try {
    const entries=cacheEntries();
    const games:Pick<Row,'id'|'white'|'black'|'year'|'event'|'date'|'round'>[]=[];
    let searches=0;
    for(const {key} of entries.reverse()){
      const path=key.slice(prefix.length);
      if(path.startsWith('games/')){
        try {
          const game=JSON.parse(readEntry(path)?.body||'null');
          if(row(game) && path==='games/'+game.id && typeof game.pgn==='string' && game.pgn.trim()){
            const {id,white,black,year,event,date,round}=game;
            games.push({id,white,black,year,event,date,round});
          }
        } catch {/* A damaged entry still counts toward usage and can be cleared. */}
      } else if(path!=='stats')searches++;
    }
    return {limit:cacheLimit(),used:entries.reduce((n,e)=>n+e.size,0),games,searches};
  } catch {return null;}
}
export function setDatabaseCacheLimit(limit:number){
  if(!databaseCacheLimits.includes(limit))throw new RangeError('Unknown cache size');
  localStorage.setItem(limitKey,String(limit));
  trimCache(limit);
  notify();
}
export function clearDatabaseCache(){
  // Discard old responses, including ones still validating PGNs. A new request
  // for the same path must not join a download started before the clear.
  generation++;
  active.clear();
  try {
    for(const key of cacheKeys())localStorage.removeItem(key);
  } finally {notify('okur-db-cleared');}
}
function storeEntry(path:string,body:string) {
  try {
    const value=JSON.stringify({time:Date.now(),body});
    const key=prefix+path;
    const remaining=cacheLimit()-2*(key.length+value.length);
    if(remaining<0)return;
    trimCache(remaining,key);
    localStorage.setItem(key,value);
    notify();
  }catch{/* Never evict reading progress, preferences or saved articles. */}
}

// WebView starts a single native GET and returns 202 until its result is ready.
// A tap can join a warm-up already in flight. Leaving a page stops the queue,
// but never cancels a request shared with the next screen.
async function poll(path:string,started:number) {
  const ctl=new AbortController();
  const deadline=setTimeout(()=>ctl.abort(),18000);
  try {
    while(!ctl.signal.aborted && started===generation) {
      const r=await fetch('/archive-data/db/'+path,{signal:ctl.signal,cache:'no-store',
        headers:{'X-Okur-Archive':'1'}});
      if(r.status===202){await pause(250);continue;}
      if(r.status===404 && path.startsWith('export.pgn?'))return '';
      if(r.status!==200)throw failure(r.status);
      return await r.text();
    }
    throw failure(503);
  } catch(e) {
    throw e.status?e:failure(503);
  } finally {clearTimeout(deadline);}
}

async function request<T>(path:string,signal:AbortSignal,ttl:number,refresh:boolean,
    parse:(body:string,cached:boolean)=>T|Promise<T>):Promise<T> {
  check(signal);
  const started=generation;
  const entry=readEntry(path);
  if(!refresh && entry && Date.now()-entry.time<(entry.body?ttl:hour/4)){
    try{
      const value=await parse(entry.body,true);
      check(signal,started);
      return value;
    }catch{check(signal,started);}
  }
  if(!active.has(path))active.set(path,poll(path,started).finally(()=>{
    if(started===generation)active.delete(path);
  }));
  let body:string;
  try {body=await active.get(path)!;}
  catch(e){
    check(signal,started);
    if(entry?.body && (e.status>=500 || e.status===429)){
      const value=await parse(entry.body,true);
      check(signal,started);
      return value;
    }
    throw e;
  }
  check(signal,started);
  const value=await parse(body,false);
  check(signal,started);
  storeEntry(path,body);
  return value;
}
function json(body:string){
  try{return JSON.parse(body);}catch{throw failure(422);}
}
export function databaseStats(signal:AbortSignal){
  // The first visit after upgrading must ask for the larger edition, even if
  // 0.7 just cached a successful check. Keep offline fallback available.
  let upgrade=false;
  const entry=readEntry('stats');
  if(entry)try{upgrade=!json(entry.body).first_new;}catch{upgrade=true;}
  return request('stats',signal,hour,upgrade,(body,cached)=>{
    const data=json(body);
    if(!Number.isSafeInteger(data?.count)||data.count<0)throw failure(422);
    const previous=readEntry('stats');
    if(!cached && previous && data.updated){
      try {
        const old=json(previous.body);
        if(old.updated!==data.updated){
          const stable=!!old.updated && old.updated===data.parent &&
            Number.isSafeInteger(data.first_new) && data.first_new===old.count+1;
          for(const k of cacheKeys()){
            const id=k.slice(prefix.length).match(/^games\/([1-9]\d*)$/);
            if(stable && id && Number(id[1])<data.first_new)continue;
            localStorage.removeItem(k);
          }
          notify('okur-db-cleared');
        }
      }catch{/* The next successful refresh replaces this entry. */}
    }
    const added=Array.isArray(data.sources)?data.sources.reduce((n,s)=>
      n+((s?.url===gaby || s?.url===championship) && Number.isSafeInteger(s.count) && s.count>0?s.count:0),0):0;
    return {count:Number(data.count),cached,added:Number.isSafeInteger(added)&&added>0?Number(added):0};
  });
}
function row(value:Row){
  return Number.isSafeInteger(value?.id) && value.id>0 && Number.isInteger(value.year)
    && ['white','black','event','site','round','eco','date','result','source'].every(k=>typeof value[k]==='string');
}
function params(filters:DatabaseFilters){
  const p=new URLSearchParams();
  for(const [key,value] of Object.entries(filters))if(value!=null && value!=='')p.set(key,String(value));
  return p.toString();
}
export function searchDatabase(filters:DatabaseFilters,signal:AbortSignal,refresh=false){
  return request('search?'+params(filters),signal,hour/4,refresh,(body,cached)=>{
    const data=json(body);
    if(!Array.isArray(data?.items)||data.items.length>100||!data.items.every(row)||
      typeof data.more!=='boolean')throw failure(422);
    return {items:data.items as Row[],more:data.more as boolean,cached};
  });
}

const historic='https://doi.org/10.6084/m9.figshare.4276523';
const lichess='https://database.lichess.org/#broadcasts';
const gaby='https://gaby.tribychess.org/';
const championship='https://gaby.tribychess.org/methods/';
function parseRecord(pgn:string,cached:boolean,q?:Query,detail?:Detail):Score|null {
  const header=pgn.split(/\r?\n\s*\r?\n/,1)[0];
  const tags=Object.fromEntries(Array.from(header.matchAll(/^\[(\w+) "([^"\r\n]*)"\]\r?$/gm),m=>[m[1],m[2]]));
  const {White,Black,SourceURL:url,Source:credit,License:licenseUrl}=tags;
  const old=url===historic, title=url===championship, otb=url===gaby || title;
  if(!White || !Black || !(old || otb || url===lichess || /^https:\/\/lichess\.org\/broadcast\/[a-zA-Z0-9_./%-]+$/.test(url)))return null;
  const expected=otb?'Based on Gaby © Yosha Iglesias, gaby.tribychess.org'+(title?' · Lichess':''):
    old?'Ana Schaigorodsky · Chess Database (2016)':'© Lichess · Broadcasts';
  if(credit!==expected)return null;
  const license=url===gaby?'CC BY-NC 4.0':old?'CC BY 4.0':'CC BY-SA 4.0';
  if(licenseUrl!=='https://creativecommons.org/licenses/'+(url===gaby?'by-nc':old?'by':'by-sa')+'/4.0/')return null;
  const originalSource=otb?tags.OriginalSource:undefined;
  if(title && originalSource!=='Lichess')return null;
  if(otb && (!originalSource || originalSource.length>600 || /[\x00-\x1f"\\<>\[\]]/.test(originalSource)
      || (detail && detail.original_source!==originalSource)))return null;
  if(detail && (detail.source_url!==url || detail.license_url!==licenseUrl || detail.license!==license ||
      detail.white!==White || detail.black!==Black || detail.date!==tags.Date || detail.result!==tags.Result ||
      detail.source!==credit || detail.year!==Number(tags.Date.slice(0,4))))return null;
  const score=parseScore(q??null,pgn,url);
  if(!score)return null;
  // Both Android's PGN link and the board's own save action keep attribution.
  tags.Changes='Mainline only. Headers and notation normalized. Comments, clock data and variations removed.';
  const provenance=['Source','SourceURL','License','Changes',...(otb?['OriginalSource']:[])];
  score.chunks[0]+='\n'+provenance.map(name=>'['+name+' "'+tags[name]+'"]').join('\n');
  const exported=['Event','Site','Date','Round','White','Black','Result','ECO',...provenance]
    .filter(name=>tags[name]).map(name=>'['+name+' "'+tags[name].replace(/[\x00-\x1f"\\]/g,'')+'"]').join('\n');
  score.database={credit,license,licenseUrl,cached,originalSource,pgn:exported+'\n\n'+score.chunks[1]+'\n'};
  return score;
}
export function databaseGame(id:number,signal:AbortSignal,refresh=false,offline=false){
  return request('games/'+id,signal,offline?Infinity:week,refresh,(body,cached)=>{
    const data=json(body) as Detail;
    if(!row(data) || data.id!==id || typeof data.pgn!=='string')throw failure(422);
    const score=parseRecord(data.pgn,cached,undefined,data);
    if(!score)throw failure(422);
    return score;
  });
}

export function mentionFilters(q:Query):DatabaseFilters {
  const known=(s:string)=>/^n\.?\s*n\.?$/i.test(s)?undefined:s;
  return {player:known(q.white),opponent:known(q.black),year:q.year?String(q.year):undefined};
}
export const databasePath=(q:Query)=>'/veritabani/?'+params(mentionFilters(q));
export async function databaseScores(q:Query,signal:AbortSignal,refresh=false):Promise<Score[]>{
  const filters=mentionFilters(q);
  if(!filters.player || !filters.opponent)return [];
  const a=lookupNames(filters.player), b=lookupNames(filters.opponent);
  const pairs=[[a[0],b[0]],[a[1],b[0]],[a[0],b[1]],[a[2],b[0]],[a[0],b[2]]];
  const started=generation;
  let attempts=0;
  for(const [player,opponent] of pairs){
    if(!player || !opponent)continue;
    if(++attempts>3)break;
    check(signal,started);
    const result=await scoresForPair(q,{...filters,player,opponent},signal,refresh);
    // Only an empty search warrants another spelling. Never relax the query
    // to override a conflicting position or an illegal score.
    if(result!==null)return result;
  }
  return [];
}
async function scoresForPair(q:Query,filters:DatabaseFilters,signal:AbortSignal,refresh:boolean){
  const path='export.pgn?'+params({...filters,limit:24});
  return request(path,signal,week,refresh,async(body,cached)=>{
    if(!body.trim())return null;
    const parts=body.trim().split(/(?=^\[Event ")/m);
    if(!body.trim().startsWith('[Event "') || parts.length>24)throw failure(422);
    const records:Score[]=[];
    for(const pgn of parts){
      check(signal);
      const score=parseRecord(pgn,cached,q);
      if(score){
        if(parts.length===24)score.database!.partial=true;
        records.push(score);
      }
      if(parts.length>1)await pause(15);
    }
    return records;
  });
}
