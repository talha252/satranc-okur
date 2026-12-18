import { Chess } from 'chess.js';
import { fold } from './archive-search.js';
import { detectMentions } from './mentions';
import type { Article } from '../data/articles';
import type { GameTarget } from './game-targets';
import data from '../data/archive-scores.json';

export type Query = {
  id:string; label:string; white:string; black:string; year?:number; result?:string;
  date?:string; event?:string; fen?:string; unordered?:boolean; diagram?:boolean;
  whiteGiven?:string; blackGiven?:string;
};
export type Score = {
  id:string; white:string; black:string; date:string; round:string; event:string; site:string;
  source:string; result:string; chunks:string[]; ply:number; weight:number;
  matchedDate?:boolean; matchedEvent?:boolean;
  identity?:string;
  database?:{credit:string; license:string; licenseUrl:string; pgn:string; cached:boolean; partial?:boolean; originalSource?:string};
};
const referenceCache = new WeakMap<Article, Query[]>();
const annotations = new WeakMap<Query,{header:string; moves:string; offset:number}>();
// Remember only why an already-filtered search was empty, never its rejected
// records. A foreground tap can then offer manual search without waiting for
// a second archive to download every game played by either player.
const conflicts=new WeakMap<Query,{fen?:string;reason:'position'|'date'}>();
export function hiddenConflict(q:Query) {
  const conflict=conflicts.get(q);
  return conflict && conflict.fen===q.fen?conflict.reason:undefined;
}
const resultSet = ['1-0','0-1','1/2-1/2'];
const hash = (text:string) => {
  let h=2166136261;
  for(const ch of text) h=Math.imul(h^ch.charCodeAt(0),16777619);
  return (h>>>0).toString(36);
};
export const archivePath = (a:Article,q:Query) => '/arsiv/'+a.slug+'/?ref='+encodeURIComponent(q.id);
export function mentionsFor(a:Article): Query[] {
  if (referenceCache.has(a)) return referenceCache.get(a)!;
  const list = new Map<string,Query>();
  a.chunks.forEach((part,i) => {
    if (!part.includes('-') && !/[‐‑‒–—−]|\sile\s/.test(part)) return;
    const hits=detectMentions(part);
    for (const hit of hits) {
      // Only the nearest caption describes a following diagram. A previous
      // game cited in the same paragraph must not inherit this position.
      const fen=hit===hits[hits.length-1]?a.chunks[i+1]?.match(/^\[FEN "([^"]+)"\]/)?.[1]:undefined;
      const key=[hit.white,hit.black,hit.year,hit.result,hit.event,fen].join('|');
      let id='m-'+hash(hit.date?key+'|'+hit.date:key);
      const previous=list.get(id);
      if(previous && (previous.whiteGiven!==hit.whiteGiven || previous.blackGiven!==hit.blackGiven))
        id='m-'+hash([key,hit.date,hit.whiteGiven,hit.blackGiven].join('|'));
      if(!list.has(id)){
        const q={...hit,id,fen,diagram:!!fen};
        const header=a.chunks[i-1]||'';
        if(!fen && /^\[Event "/.test(header))annotations.set(q,{header,moves:part,offset:hit.index});
        list.set(id,q);
      }
    }
  });
  const entries=[...list.values()];
  referenceCache.set(a, entries);
  return entries;
}

// Index entries may be opened before the article or its embedded boards ever
// render. Walk just the requested PGN to the note, including nested sidelines.
export function resolveMention(q:Query):Query {
  const context=annotations.get(q);
  if(!context)return q;
  annotations.delete(q);
  const {header,moves,offset}=context;
  if(offset>100000)return q;
  try {
    const initial=new Chess(header.match(/\[FEN "([^"]+)"\]/)?.[1]).fen();
    const lines=[{before:initial,fen:initial}];
    let count=0;
    for(const token of moves.matchAll(/\{[^}]*\}|\(|\)|[^\s(){}]+/g)){
      if(token.index!>offset || ++count>2500)break;
      const text=token[0],line=lines[lines.length-1];
      if(text==='(')lines.push({before:line.before,fen:line.before});
      else if(text===')'){
        if(lines.length<=1)break;
        lines.pop();
      } else if(text.startsWith('{')){
        if(token.index!+text.length>offset){
          if(line.fen!==initial)q.fen=line.fen;
          break;
        }
      } else {
        const san=text.replace(/^\d+\.+/,'').replace(/\$\d+/g,'');
        if(!san)continue;
        const board=new Chess(line.fen);
        board.move(san);
        line.before=line.fen;
        line.fen=board.fen();
      }
    }
  } catch { /* Keep the original query if a magazine annotation is incomplete. */ }
  return q;
}

function iso(text:string) {
  const match = text?.match(/^(\d{1,4})[./-](\d{1,2})[./-](\d{1,4})$/);
  if(!match) return '';
  const [year,month,day]=match[1].length===4?match.slice(1):match.slice(1).reverse();
  const maxDay = new Date(Date.UTC(+year,+month,0)).getUTCDate();
  return year.length===4 && +month>0 && +month<=12 && +day>0 && +day<=maxDay ?
    [year,month.padStart(2,'0'),day.padStart(2,'0')].join('.') : '';
}
const last = (name:string) => name.split(',')[0].trim().split(/\s+/).pop()!;
function givenSurname(name:string) {
  if(name.includes(',')) return name.split(',')[0];
  if (/Al[- ]Khatib$/i.test(name)) return 'Al Khatib';
  if (/Garcia Palermo$/i.test(name)) return 'Garcia Palermo';
  if (/Franco Ocampos?$/i.test(name)) return 'Franco Ocampos';
  return last(name);
}
export function queryForGame(chunks:string[], game:GameTarget): Query | null {
  if(!game.year || /^(?:Beyaz|Siyah|N\.N\.|\?)$/i.test(game.white) ||
    /^(?:Beyaz|Siyah|N\.N\.|\?)$/i.test(game.black)) return null;
  const tags=chunks[game.at], get=(key:string) => tags.match(new RegExp('\\['+key+' "([^"]+)"\\]'))?.[1]||'';
  const white=givenSurname(get('White')),black=givenSurname(get('Black'));
  const first=(name:string,surname:string)=>name.includes(',') ? name.split(',')[1]?.trim() :
    name.trim().split(/\s+/).slice(0,-surname.split(/\s+/).length).join(' ');
  const result=get('Result');
  return {id:game.id,white,black,label:white+' – '+black,year:Number(game.year), date:iso(get('Date')),
    whiteGiven:first(get('White'),white),blackGiven:first(get('Black'),black),
    event:game.place||game.event, result:resultSet.includes(result)?result:undefined,
    fen:get('FEN')||openingPosition(chunks,game)};
}

function openingPosition(chunks:string[],g:GameTarget):string {
  let moves=chunks[g.at+1]||'';
  if(!/^\s*(?:1\.|\{)/.test(moves)){
    const tags=chunks[g.at].match(/^\[(?:White|Black|Date) ".+"\]$/gm);
    const i=tags&&chunks.findIndex((c,i)=>i<g.at && tags.every(x=>c.includes(x)));
    if(i==null || i<0) return '';
    moves=chunks[i+1]||'';
  }
  const clean=stripNotes(moves);
  if(!clean) return '';
  const game=new Chess();
  for(const t of clean.split(/\s+/).slice(0,20)){
    try { game.move(t); } catch { break; }
  }
  return game.history().length>=8 ? game.fen() : '';
}

// Ignore any third-party comments, glyphs, recursive annotation variations or HTML.
// Only legal SAN, re-emitted by chess.js, can reach the reader's PGN component.
function stripNotes(body:string) {
  if(!body || body.length>100000) return '';
  let comment=false, depth=0, line=false, out='';
  for(const c of body) {
    if(line){if(c==='\n')line=false; continue;}
    if(comment){if(c==='}')comment=false;continue;}
    if(c==='{'){comment=true;out+=' ';continue;}
    if(c===';'){line=true;out+=' ';continue;}
    if(c==='('){depth++;out+=' ';continue;}
    if(c===')'){if(--depth<0)return '';continue;}
    if(!depth)out+=c;
  }
  if(depth || comment) return '';
  return out.replace(/\$\d+|[!?]|\d+\.+/g,' ').trim().replace(/\s+/g,' ');
}
// Only known transliterations are interchangeable. Similar spellings alone
// (e.g. Anderssen and Andersson) are not evidence of a player's identity.
const nameKey=(s:string)=>fold(s).replace(/\d+$/,'').trim();
const aliases=new Map<string,string[]>();
for(const group of [
  ['Grünfeld','Gruenfeld'], ['Soraas','Sørås','Soras'], ['Franco Ocampos','Franco Ocampo'],
  ['Alekhine','Aljechin','Alehin'], ['Yusupov','Jussupow','Yusupow'],
  ['Chigorin','Tchigorin','Tschigorin'], ['Korchnoi','Kortchnoi','Korchnoj'],
  ['Beliavsky','Belyavsky','Beljavsky'], ['Taimanov','Tajmanov'],
  ['Gligoric','Gligorich'], ['Petrosian','Petrosyan'], ['Ponomariov','Ponomarev'],
  ['Kasparov','Kasparow'], ['Karpov','Karpow'], ['Spassky','Spasski','Spasskij'],
  ['Smyslov','Smyslow'], ['Polugaevsky','Polugayevsky','Polugaevski'],
  ['Vasiukov','Vasyukov'], ['Böhm','Boehm'], ['Koehnlein','Köhnlein'],
]){
  for(const name of group)aliases.set(nameKey(name),group);
}
const normal=(name:string)=>nameKey(aliases.get(nameKey(name))?.[0]??name);
export function lookupNames(name:string):string[] {
  const names=[name];
  const base=name.replace(/\d+$/,'').trim();
  if(base && base!==name)names.push(base);
  for(const variant of aliases.get(nameKey(base))||[]){
    if(fold(variant)!==fold(base))names.push(variant);
  }
  return names.slice(0,3);
}
const givenKey = (name:string) => fold(name).split(' ')[0]
  .replace(/^garry$/,'gary').replace(/^mihail$/,'mikhail').replace(/^anatoli[yj]?$/,'anatoly')
  .replace(/^vass?il[iy][yj]?$/,'vasily').replace(/^aleksandr$/,'alexander')
  .replace(/^ed$/,'edward');
function compatibleGiven(expected:string|undefined,actual:string){
  if(!expected || !actual)return true;
  const a=givenKey(expected), b=givenKey(actual);
  return !a || !b || a===b || ((a.length===1 || b.length===1) && a[0]===b[0]);
}
function matches(name:string, player:string, given?:string) {
  const n=normal(name);
  if(!n || n==='n n' || n==='nn')return false;
  const [family,first='']=player.split(',');
  if(normal(family)===n)return compatibleGiven(given,first);
  if(n==='li chao' && normal(family)==='li' && nameKey(first)==='chao')return true;
  if(player.includes(','))return false;
  const words=nameKey(player).split(' ');
  for(let i=1;i<words.length;i++){
    if(normal(words.slice(i).join(' '))===n)return compatibleGiven(given,words[0]);
  }
  return false;
}
export function samePlayers(q:Query,w:string,b:string) {
  return matches(q.white,w,q.whiteGiven) && matches(q.black,b,q.blackGiven) ||
    !!q.unordered && matches(q.white,b,q.whiteGiven) && matches(q.black,w,q.blackGiven);
}
export function playerKeys(q:Query,index:Record<string,string>) {
  const keys:string[]=[];
  for(const n of [q.white,q.black]){
    const norm=normal(n).replace(/ /g,'');
    for(const [id,full] of Object.entries(index)){
      if(normal(id)===norm || normal(full)===normal(n) ||
          (normal(id).startsWith(norm) && normal(last(full))===normal(n)))
        if(!keys.includes(id)) keys.push(id);
    }
  }
  return keys;
}

function display(s:string) {return s.split(',').map(v=>v.trim()).reverse().join(' ');}
const placeNames=new Map([
  ['londra','london'],['budapeste','budapest'],['moskova','moscow'],['roma','rome'],
  ['havana','habana'],['tromso','tromsoe'],['tromsø','tromsoe'],['karlsbad','carlsbad'],
  ['viyana','vienna'],['wien','vienna'],['zurih','zurich'],['belgrad','belgrade']
]);
// "Open", "Championship" and a year are common across unrelated events.
const generic=new Set('open chess masters master international invitational fide world cup team games final finals grand swiss rapid blitz classic championship championships tournament bireysel acik satranc sampiyonasi turnuvasi finali'.split(' '));
function eventKeys(text:string) {
  return fold(text).split(' ').map(k=>placeNames.get(k)||k)
    .filter(k=>k.length>3 && !generic.has(k) && !/\d/.test(k));
}
// A board arrangement is not a position unless the side to move agrees.
// Printed diagrams often leave castling and en-passant rights unspecified.
// When recorded in a game annotation, these fields are significant too.
function positionCheck(fen:string,diagram:boolean) {
  const [board,turn,rights,ep,_,move]=fen.split(/\s+/);
  const expectedPly=diagram?0:2*(Number(move)-1)+(turn==='b'?1:0);
  return (position:string,ply:number,previous:number)=>{
    if(previous && ply!==expectedPly)return previous;
    const [layout,side,castle,target]=position.split(' ');
    if(layout!==board || side!==turn)return previous;
    if(rights && (!diagram || rights!=='-') && rights!==castle)return previous;
    if(ep && (!diagram || ep!=='-') && ep!==target)return previous;
    return ply;
  };
}
const cleanField=(v:string) => (v||'').replace(/[\x00-\x1f<>"\[\]\\&{}]/g,'').trim().slice(0,160);

export function parseScore(q:Query|null,pgn:string,source:string):Score|null {
  const sep=pgn.search(/\r?\n\s*\r?\n/);
  if(sep<0 || sep>6000) return null;
  const raw=pgn.slice(0,sep);
  const keys=Array.from(raw.matchAll(/^\[(\w+)\s+"/gm),m=>m[1]);
  if(new Set(keys).size!==keys.length)return null;
  const tag=(name:string)=>raw.match(new RegExp('^\\['+name+' "([^"\\r\\n]*)"\\]','m'))?.[1]||'';
  const w=tag('White'),b=tag('Black');
  // For direct game IDs the caller checks the exact PGN names against the
  // database row. Only citation lookups depend on surname matching.
  if(q && !samePlayers(q,w,b)) return null;
  q??={id:'db',label:'',white:w,black:b};
  const date=tag('Date'),year=date.slice(0,4),result=tag('Result');
  if(!/^(?:1[5-9]|20)\d\d$/.test(year) || q.year && Number(year)!==q.year ||
     !resultSet.includes(result) || q.result && q.result!==result ||
     tag('FEN') || tag('SetUp')==='1') return null;
  const white=cleanField(display(w)), black=cleanField(display(b));
  const round=/^\d+(\.\d+)?$/.test(tag('Round')) ? tag('Round'):'';
  const site=cleanField(tag('Site')),event=cleanField(tag('Event'));
  if(!white||!black) return null;
  const moves=stripNotes(pgn.slice(sep)).split(' ');
  if(moves.pop()!==result || !moves.length || moves.length>700) return null;
  const position=q.fen?positionCheck(q.fen,!!q.diagram):undefined;
  let ply=0;
  const chess=new Chess();
  const output:string[]=[];
  try {
    for(let i=0;i<moves.length;i++){
      const token=moves[i].replace(/^0-0-0/,'O-O-O').replace(/^0-0/,'O-O');
      if(!/^[a-hKQRBNO1-8x=+#-]{2,10}$/.test(token)) return null;
      const san=chess.move(token,{strict:true}).san;
      output.push((i%2?'':(1+i/2)+'. ')+san);
      if(position)ply=position(chess.fen(),i+1,ply);
    }
  } catch {return null;}
  if(position && !ply){
    conflicts.set(q,{fen:q.fen,reason:'position'});
    return null;
  }
  const fullDate=iso(date);
  if(q.date && fullDate && q.date!==fullDate){
    conflicts.set(q,{fen:q.fen,reason:'date'});
    return null;
  }
  const where=eventKeys(site+' '+event);
  const matchedDate=!!(q.date && fullDate===q.date);
  const matchedEvent=eventKeys(q.event||'').some(t=>where.includes(t));
  const weight=(ply?100:0)+(matchedDate?20:0)+(matchedEvent?5:0);
  const day=fullDate || year+'.??.??';
  const header=['[Event "'+(event||site||'Satranç')+'"]','[Site "'+site+'"]','[Date "'+day+'"]',
    '[White "'+white+'"]','[Black "'+black+'"]','[Result "'+result+'"]','[View "study"]'].join('\n');
  const identity=[normal(givenSurname(w)),normal(givenSurname(b)),year,result].join('|');
  const body=output.join(' ')+' '+result;
  return {white,black,source,event,site,date:fullDate||year,round,result,weight,ply,
    matchedDate,matchedEvent,identity,
    id:hash([normal(white),normal(black),fullDate||year,round,body].join('|')),chunks:[header,body]};
}
export function shortlist(scores:Score[]):Score[] {
  const sorted=scores.slice().sort((a,b)=>b.weight-a.weight||a.date.localeCompare(b.date));
  const unique:Score[]=[];
  for(const game of sorted){
    // Names abbreviated in one collection may repeat a complete game from
    // another. Keep rematches with differing rounds or calendar dates.
    if(!unique.some(g=>g.id===game.id || (g.identity && g.identity===game.identity &&
        g.chunks[1]===game.chunks[1] && (!g.round || !game.round || g.round===game.round) &&
        (g.date.length===4 || game.date.length===4 || g.date===game.date))))unique.push(game);
  }
  // An identical position or date outweighs the pair of names alone.
  if(unique.some(g=>g.ply && g.matchedDate))return unique.filter(g=>g.ply && g.matchedDate);
  if(unique.some(g=>g.ply))return unique.filter(g=>g.ply);
  if(unique.some(g=>g.matchedDate)) return unique.filter(g=>g.matchedDate);
  return unique;
}
export function autoOpen(q:Query,scores:Score[]) {
  if(scores.length!==1)return false;
  const game=scores[0];
  if(game.database?.partial)return false;
  if(q.fen)return !!game.ply && !!(q.diagram || game.ply>=8 || game.matchedDate);
  return !!game.matchedDate || !!(q.year && game.matchedEvent && !q.unordered);
}
export function bundled(q:Query){
  return data.flatMap(row=>{const game=parseScore(q,row.pgn,row.source);return game?[game]:[]});
}
export async function fromPlayer(q:Query,text:string,key:string,signal:AbortSignal) {
  const records:Score[]=[];
  if(text.length>12*1024*1024 || !/^[A-Za-z]{1,48}$/.test(key)) return records;
  let i=0;
  for (const game of text.split(/(?=^\[Event ")/m)) {
    if(signal.aborted)break;
    if(++i%320===0) await new Promise(r=>setTimeout(r,0));
    if(q.year && !game.slice(0,1000).includes('[Date "'+q.year)) continue;
    const score=parseScore(q,game,'https://www.pgnmentor.com/players/'+key+'/');
    if(score)records.push(score);
    if(records.length>=100) break;
  }
  return records;
}
