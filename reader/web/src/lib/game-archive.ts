import { Chess } from 'chess.js';
import { fold } from './archive-search.js';
import { detectMentions } from './mentions';
import type { Article } from '../data/articles';
import type { GameTarget } from './game-targets';
import data from '../data/archive-scores.json';

export type Query = {
  id:string; label:string; white:string; black:string; year?:number; result?:string;
  date?:string; event?:string; fen?:string; unordered?:boolean; diagram?:boolean;
};
export type Score = {
  id:string; white:string; black:string; date:string; round:string; event:string; site:string;
  source:string; result:string; chunks:string[]; ply:number; dateConflict:boolean; weight:number;
  database?:{credit:string; license:string; licenseUrl:string; pgn:string; cached:boolean; partial?:boolean};
};
const referenceCache = new WeakMap<Article, Query[]>();
const annotations = new WeakMap<Query,{header:string; moves:string; offset:number}>();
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
    for (const hit of detectMentions(part)) {
      const fen = a.chunks[i+1]?.match(/^\[FEN "([^"]+)"\]/)?.[1];
      const id='m-'+hash([hit.white,hit.black,hit.year,hit.result,hit.event,fen].join('|'));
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
  const match = text?.match(/^(\d{1,4})[.-](\d{1,2})[.-](\d{1,4})$/);
  if(!match) return '';
  const [year,month,day]=match[1].length===4?match.slice(1):match.slice(1).reverse();
  return year.length===4 && +month>0 && +day>0 ?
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
  const result=get('Result');
  return {id:game.id,white,black,label:white+' – '+black,year:Number(game.year), date:iso(get('Date')),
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
const normal = (name:string) => fold(name).replace(/\d+$/,'').replace(/\s+/g,' ').trim()
  .replace(/^gruenfeld$/, 'grunfeld').replace(/^franco ocampo$/, 'franco ocampos');
function matches(name:string, player:string) {
  const n=normal(name);
  if(!n || n==='n n') return false;
  const other=normal(player.split(',')[0]);
  return n===other || (!player.includes(',') && other.endsWith(' '+n)) ||
    (n==='li chao' && other==='li' && normal(player).startsWith('li chao'));
}
export function samePlayers(q:Query,w:string,b:string) {
  return matches(q.white,w) && matches(q.black,b) ||
    !!q.unordered && matches(q.white,b) && matches(q.black,w);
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
function samePosition(fen:string,target:string,diagram=false) {
  const n=diagram?1:2;
  return fen.split(' ').slice(0,n).join(' ')===target.split(' ').slice(0,n).join(' ');
}
const cleanField=(v:string) => (v||'').replace(/[\x00-\x1f<>"\[\]\\&{}]/g,'').trim().slice(0,160);

export function parseScore(q:Query|null,pgn:string,source:string):Score|null {
  const sep=pgn.search(/\r?\n\s*\r?\n/);
  if(sep<0 || sep>6000) return null;
  const raw=pgn.slice(0,sep);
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
  let ply=0;
  const chess=new Chess();
  const output:string[]=[];
  try {
    for(let i=0;i<moves.length;i++){
      const token=moves[i].replace(/^0-0-0/,'O-O-O').replace(/^0-0/,'O-O');
      if(!/^[a-hKQRBNO1-8x=+#-]{2,10}$/.test(token)) return null;
      const san=chess.move(token,{strict:true}).san;
      output.push((i%2?'':(1+i/2)+'. ')+san);
      if(q.fen && samePosition(chess.fen(),q.fen,q.diagram)){
        // A repeated position can be the final move of a draw. Prefer the
        // occurrence in the note if its move number and side are available.
        const parts=q.fen.split(' ');
        if(!ply || (!q.diagram && i+1===2*(Number(parts[5])-1)+(parts[1]==='b'?1:0)))ply=i+1;
      }
    }
  } catch {return null;}
  const fullDate=iso(date);
  const dateConflict=!!(q.date && fullDate && q.date!==fullDate);
  const where=fold(site+' '+event).split(' ');
  const eventMatch=fold(q.event).split(' ').some(t=>t.length>3 && where.includes(t));
  const weight=(ply?100:0)+(q.date && fullDate===q.date?20:0)+(eventMatch?5:0)-(dateConflict?10:0);
  const day=fullDate || year+'.??.??';
  const header=['[Event "'+(event||site||'Satranç')+'"]','[Site "'+site+'"]','[Date "'+day+'"]',
    '[White "'+white+'"]','[Black "'+black+'"]','[Result "'+result+'"]','[View "study"]'].join('\n');
  return {white,black,source,event,site,date:fullDate||year,round,result,weight,ply,dateConflict,
    id:hash([normal(white),normal(black),year,round,output.join(' '),result].join('|')),chunks:[header,output.join(' ')+' '+result]};
}
export function shortlist(scores:Score[]):Score[] {
  const sorted=scores.slice().sort((a,b)=>b.weight-a.weight||a.date.localeCompare(b.date));
  const seen=new Set<string>();
  const unique=sorted.filter(g=>!seen.has(g.id)&&seen.add(g.id));
  // An identical position or date outweighs the pair of names alone.
  if(unique.some(g=>g.ply)) return unique.filter(g=>g.ply);
  if(unique.some(g=>g.weight>=20)) return unique.filter(g=>g.weight>=20);
  return unique.filter(g=>!g.dateConflict);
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
