import { asset, archiveEnabled } from './portable';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronUp, ChevronDown, ChevronLeft, ChevronRight, FlipVertical2, Pin, PinOff, Scan, Grid2X2, ArrowUpRight } from 'lucide-react';
import { Chess } from 'chess.js';
import { gamesFor } from './catalog';
import type { Article } from './data/articles';
import { gameTargets, type GameTarget } from './lib/game-targets';
import { mentionsFor } from './lib/game-archive';
import { referencesPath } from './people';
import './study.css';

type Move = {from?: string; to?: string; san?: string};
type Position = {fen: string; move?: Move};
type Engine = {
  state:{index:number; history:Move[]; moves:string[]; playing:boolean};
  puzzle?:{active:boolean};
  _variation?:{index:number; fens:string[]; verbose:Move[]; mainStateIndex:number; playing:boolean};
  pause:()=>void; goTo:(index:number)=>void; variationGoTo:(index:number)=>void;
  _pauseVariationPlay?:()=>void;
};
type Player = HTMLElement & {_engine?:Engine};
type Frame = Position & {id:string; index:number; last:number; locked:boolean; branch:boolean};
const initial = new Chess().fen();
const target = (id:string) => document.getElementById(id);
const playerOf = (id:string) => Array.from(target(id)?.querySelectorAll<Player>('pgn-player') || [])
  .find(p=> !p.closest('[aria-hidden="true"]') && p.getClientRects().length && p._engine?.state?.moves?.length);
const start = (a:Article,g:GameTarget) => a.chunks[g.at]?.match(/^\[FEN "([^"]+)"\]/m)?.[1] || initial;
const surname = (text:string) => text.trim().split(/\s+/).pop();

// Only the embedded player can advance a puzzle. A printed score without
// a player gets its own legal main line, never a solution or a variation.
function printed(a:Article,g:GameTarget):Position[]{
  const header=a.chunks[g.at], raw=a.chunks[g.at+1] || '';
  const positions:Position[]=[{fen:start(a,g)}];
  if(g.watch || /^\[(Flip|Player) /m.test(header) || /\[P\s*\d*\]/i.test(raw))return positions;
  let line=raw.replace(/\{[^}]*\}/g,' ');
  for(let i=0;i<24 && line.includes('(');i++)line=line.replace(/\([^()]*\)/g,' ');
  try {
    const chess=new Chess(positions[0].fen);
    for(const san of line.replace(/\d+\.+|\$\d+|[!?]/g,' ').trim().split(/\s+/).slice(0,512)){
      if(!san || /^(?:\*|1-0|0-1|1\/2-1\/2)$/.test(san))break;
      const move=chess.move(san);
      positions.push({fen:chess.fen(),move});
    }
  } catch { /* Keep the last legal position when an article has incomplete notation. */ }
  return positions;
}

function current(g:GameTarget, frames:Position[], at:number):Frame {
  const player=playerOf(g.id);
  const engine=player?._engine;
  const fen=player?.querySelector<HTMLElement>('.player-container')?.dataset.currentFen;
  if(!engine || !fen){
    const index=Math.min(at,frames.length-1);
    return {...frames[index],id:g.id,index,last:frames.length-1,locked:false,branch:false};
  }
  const branch=engine._variation;
  const index=branch?.index ?? engine.state.index;
  const move=(branch?branch.verbose:engine.state.history)?.[index-1];
  return {id:g.id,fen,move,index,branch:!!branch,locked:!!engine.puzzle?.active,
    last:branch?branch.fens.length-1:engine.state.moves.length};
}

function Board({pos,flipped}:{pos:Position; flipped:boolean}) {
  const cells=useMemo(()=>{
    const board=pos.fen.split(' ')[0].replace(/[1-8]/g,n=>' '.repeat(Number(n))).replace(/\//g,'');
    return Array.from({length:64},(_,i)=>{
      const j=flipped?63-i:i;
      const square='abcdefgh'[j%8]+(8-Math.floor(j/8)), piece=board[j]||' ';
      const code= /[prnbqk]/i.test(piece)? (piece===piece.toUpperCase()?'w':'b')+piece.toUpperCase():'';
      const active=square===pos.move?.from || square===pos.move?.to;
      return <span key={i} className={((i+Math.floor(i/8))%2?'dark':'')+(active?' last':'')}>
        {code && <img alt="" draggable={false} src={asset('/chesspublica/pieces/'+code+'.png')}/>}
      </span>;
    });
  },[pos.fen,flipped,pos.move?.from,pos.move?.to]);
  return <span className="sd-board" data-fen={pos.fen} aria-hidden>{cells}</span>;
}

function moveLabel(pos:Frame){
  const fields=pos.fen.split(' ');
  const whitePlayed=fields[1]==='b';
  const number=Number(fields[5]||1)-(whitePlayed?0:1);
  return pos.move?.san ? number+(whitePlayed?'. ':'… ')+pos.move.san :
    pos.branch?'Varyant':fields[1]==='b'?'Siyah oynar':'Beyaz oynar';
}

function Dock({a,games}:{a:Article;games:GameTarget[]}){
  const anchor=useRef<HTMLElement>(null);
  const indices=useRef(new Map<string,number>());
  const [selected,select]=useState(games[0]);
  const [pinned,pin]=useState(false);
  const [collapsed,collapse]=useState(false);
  const [flip,rotate]=useState(false);
  const [revision,redraw]=useState(0);
  const frames=useMemo(()=>printed(a,selected),[a,selected]);
  const pos=useMemo(()=>current(selected,frames,indices.current.get(selected.id)??0),[selected,frames,revision]);
  const match=gamesFor(a).find(m=>m.game.key===selected.key);
  const name=selected.white==='Beyaz' && selected.black==='Siyah'?selected.event:
    surname(selected.white)+' – '+surname(selected.black);
  const white=pos.fen.split(' ')[1]==='w';
  const link=match && match.path+(!pos.branch && !pos.locked && pos.index && match.game.watch ? '#hamle-'+pos.index : '');

  // Reserve a scroll margin for chapter links and the live player below the dock.
  useLayoutEffect(()=>{
    const el=anchor.current!;
    const root=el.parentElement!;
    const pad=()=>{root.style.setProperty('--sd-offset',(el.offsetHeight+(parseFloat(getComputedStyle(el).top)||0)+6)+'px');};
    const resize=new ResizeObserver(pad);
    resize.observe(el);
    pad();
    return ()=>{resize.disconnect();root.style.removeProperty('--sd-offset');};
  },[]);

  // Follow the section currently being read. A tap wins over automatic
  // selection, and Pin keeps that game while the article scrolls underneath.
  useEffect(()=>{
    const body=document.querySelector('article.reading [data-cp]');
    if(!body)return;
    let pending=0;
    const follow=()=>{
      pending=0;
      if(pinned || !anchor.current)return;
      const edge=anchor.current.getBoundingClientRect().bottom;
      const focus=edge+Math.max(0,innerHeight-edge)*.37;
      let best=Infinity, nearest:GameTarget|undefined;
      for(const g of games){
        const el=target(g.id);
        if(!el?.getClientRects().length || el.closest('[aria-hidden="true"]'))continue;
        const r=el.getBoundingClientRect(),distance=Math.max(0,r.top-focus,focus-r.bottom);
        if(distance<best){nearest=g;best=distance;}
      }
      if(nearest)select(nearest);
    };
    const queue=()=>{if(!pending)pending=requestAnimationFrame(follow);};
    const interact=(e:Event)=>{
      if(pinned)return;
      const el=(e.target as Element)?.closest('[id^="oyun-"]');
      const hit=games.find(g=>g.id===el?.id);
      if(hit)select(hit);
    };
    const reflow=new ResizeObserver(queue);
    reflow.observe(body);
    body.addEventListener('pointerdown',interact,true);
    window.addEventListener('scroll',queue,{passive:true});
    window.addEventListener('resize',queue);
    queue();
    return ()=>{
      cancelAnimationFrame(pending);
      reflow.disconnect();
      body.removeEventListener('pointerdown',interact,true);
      window.removeEventListener('scroll',queue);
      window.removeEventListener('resize',queue);
    };
  },[games,pinned]);

  useEffect(()=>{
    const el=target(selected.id);
    if(!el)return;
    let frame=0;
    const refresh=()=>{if(!frame)frame=requestAnimationFrame(()=>{frame=0;redraw(i=>i+1);});};
    const events=['cp-move','cp-variation-move','cp-puzzle'];
    events.forEach(name=>el.addEventListener(name,refresh));
    const watcher=new MutationObserver(refresh);
    watcher.observe(el,{subtree:true,attributes:true,attributeFilter:['data-current-fen','aria-hidden']});
    refresh();
    return ()=>{
      cancelAnimationFrame(frame);
      events.forEach(name=>el.removeEventListener(name,refresh));
      watcher.disconnect();
    };
  },[selected]);

  const jump=()=>{
    const el=playerOf(selected.id)||target(selected.id);
    el?.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'});
  };
  function step(dir:number){
    const engine=playerOf(selected.id)?._engine;
    if(engine?.puzzle?.active)return;
    if(engine){
      // At a fork ChessPublica only permits a forward step through
      // its branch picker. A plain goTo() here would silently stall.
      const main=dir>0 && target(selected.id)?.querySelector<HTMLElement>('pgn-study .pgn-study-picker-row.mainline');
      if(main){
        main.click();
        if(engine.state.playing)engine.pause();
        redraw(i=>i+1);
        return;
      }
      const branch=engine._variation;
      if(branch){
        if(branch.playing)engine._pauseVariationPlay?.();
        const next=branch.index+dir;
        if(next>0 && next<branch.fens.length)engine.variationGoTo(next);
        else engine.goTo(branch.mainStateIndex);
      } else {
        if(engine.state.playing)engine.pause();
        engine.goTo(engine.state.index+dir);
      }
    }else indices.current.set(selected.id,Math.max(0,Math.min(frames.length-1,pos.index+dir)));
    redraw(i=>i+1);
  }
  const label=moveLabel(pos);
  const fold=<button type="button" onClick={()=>collapse(!collapsed)} aria-expanded={!collapsed}
    aria-label={collapsed?'Çalışma tahtasını aç':'Çalışma tahtasını küçült'}>
    {collapsed?<ChevronDown size={20}/>:<ChevronUp size={20}/>}</button>;
  const move=<span className="sd-move" aria-live="polite">
    <i aria-label={white?'Sıra beyazda':'Sıra siyahta'} className={white?'':'black'}/>{label}</span>;
  return <aside className={'study-dock'+(collapsed?' sd-small':'')} ref={anchor} aria-label="Çalışma tahtası" data-game={selected.id}>
    {collapsed?<>
      <button className="sd-summary" type="button" onClick={()=>collapse(false)}>
        <Grid2X2 size={17}/><span>{name}</span>{move}
      </button>{fold}
    </>:<>
      <button type="button" className="sd-focus" aria-label="Yazıdaki tahtaya git" onClick={jump}>
        <Board pos={pos} flipped={flip}/>
      </button>
      <div className="sd-panel">
        <div className="sd-top">
          <button type="button" aria-pressed={pinned} aria-label={pinned?'Yazıyı takip et':'Oyunu sabitle'} onClick={()=>pin(!pinned)}>
            {pinned?<PinOff size={17}/>:<Pin size={17}/>}
          </button>
          <button type="button" onClick={jump} aria-label="Konuma git"><Scan size={18}/></button>
          {fold}
        </div>
        <div className="sd-info">
          {link?<Link to={link} aria-label={name+' · Tam analiz'}><span>{name}</span><ArrowUpRight size={15}/></Link>:<span>{name}</span>}
          {move}
        </div>
        <div className="sd-steps">
          {pos.locked || (!pos.last && !pos.branch)?
            <button type="button" className="sd-puzzle" onClick={jump}>{pos.locked?'Bulmacaya git':'Oyuna git'}<ChevronRight size={17}/></button>:
            <button type="button" onClick={()=>step(-1)} disabled={!pos.branch && pos.index===0} aria-label="Önceki hamle"><ChevronLeft size={21}/></button>}
          <button type="button" aria-label="Tahtayı çevir" aria-pressed={flip} onClick={()=>rotate(!flip)}><FlipVertical2 size={18}/></button>
          {!pos.locked && (!!pos.last||pos.branch) && <button type="button" onClick={()=>step(1)}
            disabled={!pos.branch && pos.index>=pos.last} aria-label="Sonraki hamle"><ChevronRight size={21}/></button>}
        </div>
      </div>
    </>}
  </aside>;
}

export default function StudyDock({a}:{a:Article}){
  const games=useMemo(()=>gameTargets(a.chunks),[a]);
  if(games.length)return <Dock key={a.slug} a={a} games={games}/>;
  const archive=archiveEnabled && mentionsFor(a).length>0;
  return <Link className="sd-empty" to={archive? referencesPath(a)+'?liste=arsiv':'/oyunlar/'}>
    <Grid2X2 size={17}/>{archive?'Yazıda anılan oyunlar':'Derginin oyunları'}<ChevronRight size={17}/>
  </Link>;
}

