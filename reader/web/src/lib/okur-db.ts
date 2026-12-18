import {parseScore, type Query, type Score} from './game-archive';

export type DatabaseFilters = {
  player?:string; opponent?:string; year?:string; event?:string; eco?:string;
  limit?:number; offset?:number;
};
type Row = {
  id:number; white:string; black:string; event:string; site:string; date:string;
  year:number; round:string; eco:string; result:string; source:string;
};
type Detail = Row & {pgn:string; source_url:string; license:string; license_url:string};
const prefix='svs1.db6.';
const hour=3600000;
const week=168*hour;
const active=new Map<string,Promise<string>>();
const failure=(status:number)=>Object.assign(new Error('Archive request failed'),{status});
const pause=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms));
function check(signal:AbortSignal) {
  if(signal.aborted)throw new DOMException('Cancelled','AbortError');
}
type Entry={time:number;body:string};
function readEntry(path:string):Entry|undefined {
  try {
    const entry=JSON.parse(localStorage.getItem(prefix+path)||'null');
    if(typeof entry?.body==='string' && Number.isFinite(entry.time))return entry;
  }catch{/* Expired or unavailable WebView storage. */}
}
function storeEntry(path:string,body:string) {
  const value=JSON.stringify({time:Date.now(),body});
  if(value.length>750000)return;
  try {
    const key=prefix+path;
    const entries=Object.keys(localStorage).filter(k=>k.startsWith(prefix)&&k!==key)
      .map(k=>{
        const stored=localStorage.getItem(k)||'';
        const time=Number(stored.match(/^\{"time":(\d+)/)?.[1])||0;
        return {key:k,time,size:k.length+stored.length};
      }).sort((a,b)=>a.time-b.time);
    let total=entries.reduce((n,e)=>n+e.size,key.length+value.length);
    for(const e of entries){
      if(total<=750000)break;
      localStorage.removeItem(e.key);
      total-=e.size;
    }
    localStorage.setItem(key,value);
  }catch{/* Never evict reading progress, preferences or saved articles. */}
}

// WebView starts a single native GET and returns 202 until its result is ready.
// A tap can join a warm-up already in flight. Leaving a page stops the queue,
// but never cancels a request shared with the next screen.
async function poll(path:string) {
  const ctl=new AbortController();
  const deadline=setTimeout(()=>ctl.abort(),18000);
  try {
    while(!ctl.signal.aborted) {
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
  const entry=readEntry(path);
  if(!refresh && entry && Date.now()-entry.time<(entry.body?ttl:hour/4)){
    try{return await parse(entry.body,true);}catch{check(signal);}
  }
  if(!active.has(path))active.set(path,poll(path).finally(()=>active.delete(path)));
  let body:string;
  try {body=await active.get(path)!;}
  catch(e){
    check(signal);
    if(entry?.body && (e.status>=500 || e.status===429))return parse(entry.body,true);
    throw e;
  }
  check(signal);
  const value=await parse(body,false);
  check(signal);
  storeEntry(path,body);
  return value;
}
function json(body:string){
  try{return JSON.parse(body);}catch{throw failure(422);}
}
export function databaseStats(signal:AbortSignal){
  return request('stats',signal,hour,false,(body,cached)=>{
    const data=json(body);
    if(!Number.isSafeInteger(data?.count)||data.count<0)throw failure(422);
    const previous=readEntry('stats');
    if(!cached && previous && data.updated){
      try {
        if(json(previous.body).updated!==data.updated){
          for(const k of Object.keys(localStorage))if(k.startsWith(prefix))localStorage.removeItem(k);
        }
      }catch{/* The next successful refresh replaces this entry. */}
    }
    return {count:Number(data.count),cached};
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
function parseRecord(pgn:string,cached:boolean,q?:Query,detail?:Detail):Score|null {
  const header=pgn.split(/\r?\n\s*\r?\n/,1)[0];
  const tags=Object.fromEntries(Array.from(header.matchAll(/^\[(\w+) "([^"\r\n]*)"\]\r?$/gm),m=>[m[1],m[2]]));
  const {White,Black,SourceURL:url,Source:credit,License:licenseUrl}=tags;
  const old=url===historic;
  if(!White || !Black || !(old || url===lichess || /^https:\/\/lichess\.org\/broadcast\/[a-zA-Z0-9_./%-]+$/.test(url)))return null;
  if(credit!==(old?'Ana Schaigorodsky · Chess Database (2016)':'© Lichess · Broadcasts'))return null;
  const license=old?'CC BY 4.0':'CC BY-SA 4.0';
  if(licenseUrl!=='https://creativecommons.org/licenses/'+(old?'by':'by-sa')+'/4.0/')return null;
  if(detail && (detail.source_url!==url || detail.license_url!==licenseUrl || detail.license!==license ||
      detail.white!==White || detail.black!==Black || detail.date!==tags.Date || detail.result!==tags.Result ||
      detail.source!==credit || detail.year!==Number(tags.Date.slice(0,4))))return null;
  const score=parseScore(q??null,pgn,url);
  if(!score)return null;
  // Both Android's PGN link and the board's own save action keep attribution.
  tags.Changes='Mainline only. Headers and notation normalized. Comments, clock data and variations removed.';
  score.chunks[0]+='\n'+['Source','SourceURL','License','Changes'].map(name=>'['+name+' "'+tags[name]+'"]').join('\n');
  const exported=['Event','Site','Date','Round','White','Black','Result','ECO','Source','SourceURL','License','Changes']
    .filter(name=>tags[name]).map(name=>'['+name+' "'+tags[name].replace(/[\x00-\x1f"\\]/g,'')+'"]').join('\n');
  score.database={credit,license,licenseUrl,cached,pgn:exported+'\n\n'+score.chunks[1]+'\n'};
  return score;
}
export function databaseGame(id:number,signal:AbortSignal,refresh=false){
  return request('games/'+id,signal,week,refresh,(body,cached)=>{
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
  const path='export.pgn?'+params({...filters,limit:24});
  return request(path,signal,week,refresh,async(body,cached)=>{
    if(!body.trim())return [];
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
