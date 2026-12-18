import {useEffect, useMemo, useState} from 'react';
import {Link, useLocation, useNavigate} from 'react-router-dom';
import {ArrowUpRight, BookOpen, Check, ChevronRight, Database, Search, RotateCcw, List, Share2} from 'lucide-react';
import {articlePath, type Article} from './data/articles';
import {archivePath, bundled, fromPlayer, mentionsFor, parseScore, playerKeys, queryForGame,
  resolveMention, samePlayers, shortlist, type Query, type Score} from './lib/game-archive';
import {gamesFor} from './catalog';
import {analysisGames} from './lib/game-targets';
import ArticleBody from './components/ArticleBody';
import {followMove} from './components/GameLinks';
import PositionLink from './components/PositionLink';

export function ArchiveList({a}:{a:Article}){
  return <div className="archive-list">{mentionsFor(a).map(q=>
    <Link className="archive-row" key={q.id} to={archivePath(a,q)}>
      <Database size={17}/>
      <span><strong>{q.white} {q.unordered?'·':'–'} {q.black}</strong>
        <small>{[q.event,q.year,q.result?.replace(/1\/2/g,'½')].filter(Boolean).join(' · ')||'Yazıda anılan oyun'}</small></span>
      <ChevronRight size={18}/>
    </Link>)}</div>;
}

const memory=new Map<string,Score[]>();
const pause=(ms:number)=>new Promise(r=>setTimeout(r,ms));
async function native(path:string,signal:AbortSignal) {
  const start=Date.now();
  while(!signal.aborted && Date.now()-start<48000){
    const response=await fetch('/archive-data/'+path,{signal,cache:'no-store',headers:{'X-Okur-Archive':'1'}});
    if(response.status===202){await pause(400);continue;}
    if(response.status!==200)throw Error('archive unavailable');
    return response.text();
  }
  throw Error('timeout');
}

async function masters(q:Query,signal:AbortSignal) {
  const records:Score[]=[];
  if(!q.fen || !q.year || q.year<1952)return records;
  const ids=JSON.parse(await native('masters?fen='+encodeURIComponent(q.fen)+'&year='+q.year,signal));
  for(const hit of ids){
    if(!/^[a-zA-Z0-9]{8}$/.test(hit.id)||hit.year!==q.year||!samePlayers(q,hit.white,hit.black))continue;
    const game=parseScore(q,await native('score/'+hit.id,signal),'https://explorer.lichess.org/masters/pgn/'+hit.id);
    if(game?.ply)records.push(game);
    if(records.length>=4)break;
  }
  return records;
}
async function findScores(q:Query,signal:AbortSignal){
  const directory=await fetch('/archive-players.json',{signal}).then(r=>r.json());
  const keys=playerKeys(q,directory);
  let failed=false;
  if(q.fen && q.year>=1952){
    try{
      const found=await masters(q,signal);
      if(found.length)return found;
    }catch{ failed=true; }
  }
  for(const key of keys.slice(0,2)){
    if(signal.aborted)throw Error('stop');
    try {
      const text=await native('players/'+key,signal);
      const found=await fromPlayer(q,text,key,signal);
      if(found.length)return found;
    }catch{failed=true;}
  }
  if(failed)throw Error('unavailable');
  return [];
}
function origin(score:Score){
  if(score.source.includes('historicchessgames.com'))return 'Historic Chess Games';
  if(score.source.includes('explorer.lichess.org'))return 'Lichess Masters · PGN';
  if(score.source.includes('lichess.org/broadcast/'))return 'Lichess Broadcast';
  return 'PGN Mentor';
}
const day=(date:string)=>date.split('.').reverse().join('.');
const outcome=(g:Score)=>g.result.replace(/1\/2/g,'½').replace('-','–');
const detail=(g:Score)=>[g.site&&g.site!=='?'?g.site:g.event,day(g.date),g.round && 'Tur '+g.round].filter(Boolean).join(' · ');

function Board({a,record,query,choices}:{a:Article;record:Score;query:Query;choices:boolean}){
  const game=useMemo(()=>analysisGames(record.chunks)[0],[record]);
  useEffect(()=>{
    const section=document.querySelector<HTMLElement>('.archive-study section[id]');
    if(section && record.ply && query.id.startsWith('m-')) return followMove(section,record.ply);
  },[record,query]);
  const backTo=archivePath(a,query);
  const navigate=useNavigate();
  const fromList=useLocation().state?.fromList;
  const source=origin(record);
  const turnMismatch=query.diagram && record.ply>0 &&
    query.fen?.split(' ')[1] !== (record.ply%2 ? 'b' : 'w');
  return <article className="reading analysis-page archive-study">
    <header className="match-head">
      <div className="small-label">{detail(record)}</div>
      <h1>{record.white} <em>–</em> {record.black}</h1>
      <div className="archive-outcome">
        <strong>{outcome(record)}</strong>
        {record.ply>0 && <span><Check size={15}/>{turnMismatch?'Taş dizilimi eşleşti':'Konum eşleşti'}</span>}
        {choices&& <Link to={backTo} replace onClick={event=>{
          if(fromList && history.state?.idx>0){event.preventDefault();navigate(-1);}
        }}><List size={16}/>Diğer oyunlar</Link>}
      </div>
      {record.dateConflict && <p className="archive-note">Yazıda {day(query.date)}, arşivde {day(record.date)}. Konum aynı.</p>}
      {turnMismatch && <p className="archive-note">Diyagramdaki hamle sırası farklı. Arşiv kaydında sıra {record.ply%2?'Siyahta':'Beyazda'}.</p>}
      <div className="game-actions">
        <Link to={articlePath(a)}><BookOpen size={15}/>{a.unlisted?'Bölüm':'Yazı'}</Link>
        <a href={record.source}>Kaynak <ArrowUpRight size={15}/></a><PositionLink/>
      </div>
      <a className="archive-credit" href={record.source}>{source} <ArrowUpRight size={13}/></a>
    </header>
    <ArticleBody chunks={record.chunks} analysis={game}/>
    <footer className="archive-note">
      <p>{record.event}</p>
      <a href={record.source}>{source} ↗</a>
      {source==='Lichess Broadcast' && <p>© Lichess · <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a> · Ana hat, sadeleştirilmiş kayıt.</p>}
    </footer>
  </article>;
}

function Lookup({a,query:q}:{a:Article;query:Query}){
  const params=new URLSearchParams(useLocation().search);
  const id=params.get('oyun');
  const [retry,again]=useState(0);
  const key=archivePath(a,q)+'|'+(q.fen||'');
  const [items,setItems]=useState(()=>memory.get(key)??shortlist(bundled(q)));
  const [phase,setPhase]=useState(items.length?'done':'busy');
  useEffect(()=>{
    if(items.length && !retry)return;
    const signal=new AbortController();
    setPhase('busy');
    findScores(q,signal.signal).then(found=>{
      if(signal.signal.aborted)return;
      const list=shortlist(found);
      if(list.length){
        if(memory.size>=40)memory.delete(memory.keys().next().value);
        memory.set(key,list);
      }
      setItems(list);
      setPhase('done');
    }).catch(()=>{if(!signal.signal.aborted)setPhase('error');});
    return ()=>signal.abort();
  },[key,retry]);
  const [page,setPage]=useState(0);
  const definite=items.length===1 && (!!items[0].ply || (!q.fen &&
    ((!!q.year && items[0].weight>=5 && !q.unordered) || items[0].weight>=20)));
  const selected=id?items.find(g=>g.id===id):definite?items[0]:null;
  if(selected)return <Board a={a} query={q} record={selected} choices={!definite}/>;
  const shown=items.slice(page*4,page*4+4);
  const text=[q.white,q.black,q.year,q.event].filter(Boolean).join(' ');
  return <div className="pad archive-page">
    <div className="small-label"><Database size={17}/>Yazıda anılan oyun</div>
    <h1>{q.white} <em>{q.unordered?'·':'–'}</em> {q.black}</h1>
    <p className="archive-context">{[q.event,q.year,q.result?.replace(/1\/2/g,'½')].filter(Boolean).join(' · ')}</p>
    {phase==='busy'?<div className="archive-status" role="status"><Search size={19}/> Oyun aranıyor…</div> :
      items.length ? <>
        <h2>{items.length===1?'Olası eşleşme':'Hangi oyun?'}</h2>
        {q.fen && !items[0].ply && <p className="archive-note">Oyuncular eşleşti. Yazıdaki konum doğrulanamadı.</p>}
        {shown.map(g=>
          <Link key={g.id} className="archive-row candidate" to={archivePath(a,q)+'&oyun='+g.id} state={{fromList:true}}>
            <span><strong>{g.white} – {g.black}</strong><small>{detail(g)}</small>
              <small>{origin(g)} · {Math.ceil((g.chunks[1].match(/\d+\./g)||[]).length)} hamle</small>
            </span>
            <b>{outcome(g)}</b><ChevronRight size={18}/>
          </Link>)}
        {items.length>4 && <div className="archive-more">
          <button disabled={page===0} onClick={()=>setPage(page-1)}>Önceki</button>
          <span>{page+1} / {Math.ceil(items.length/4)}</span>
          <button disabled={page*4+4>=items.length} onClick={()=>setPage(page+1)}>Sonraki</button>
        </div>}
      </> : <>
        <p role="status" className="archive-status">{phase==='error'?'Arşive ulaşılamadı.':'Bu bilgilerle doğrulanmış bir oyun bulunamadı.'}</p>
        <div className="archive-more">
          <button onClick={()=>again(retry+1)}><RotateCcw size={15}/>Yeniden ara</button>
          <a href={'satrancokur://share?text='+encodeURIComponent(text)}><Share2 size={15}/>Bilgileri paylaş</a>
        </div>
      </>}
    <Link className="archive-return" to={articlePath(a)}><BookOpen size={18}/>{a.title}</Link>
  </div>;
}
export default function Archive({a}:{a:Article}){
  const location=useLocation();
  const id=new URLSearchParams(location.search).get('ref');
  const query=useMemo(()=>{
    const mention=mentionsFor(a).find(q=>q.id===id);
    if(mention)return resolveMention(mention);
    const game=gamesFor(a).find(m=>m.game.id===id);
    return game?queryForGame(a.chunks,game.game):null;
  },[a,id]);
  return query?<Lookup key={query.id} a={a} query={query}/>:<div className="pad archive-page">
    <h1>Yazıda anılan oyunlar</h1><ArchiveList a={a}/><Link className="archive-return" to={articlePath(a)}>{a.title}</Link>
  </div>;
}
