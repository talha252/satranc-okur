import {useEffect, useState} from 'react';
import {Link} from 'react-router-dom';
import {Check, ChevronDown, ChevronRight, HardDrive, Trash2} from 'lucide-react';
import {clearDatabaseCache, databaseCacheLimits, databaseStorage, setDatabaseCacheLimit} from './lib/okur-db';
import './offline-storage.css';

const player=(name:string)=>name.replace(/^([^,]+),\s*(.+)$/,'$2 $1');
const known=(text:string)=>text && !/^[?\s-]+$/.test(text);
function size(bytes:number){
  if(bytes<1000)return bytes+' B';
  const mb=bytes>=1_000_000;
  return (bytes/(mb?1_000_000:1000)).toLocaleString('tr-TR',{maximumFractionDigits:2})+(mb?' MB':' KB');
}

export default function OfflineStorage(){
  const [cache,setCache]=useState(databaseStorage);
  const [pending,ask]=useState<number|'clear'|null>(null);
  const [notice,setNotice]=useState('');
  const [shown,show]=useState(3);
  useEffect(()=>{
    const refresh=()=>setCache(databaseStorage());
    window.addEventListener('okur-db-changed',refresh);
    window.addEventListener('okur-db-cleared',refresh);
    return ()=>{
      window.removeEventListener('okur-db-changed',refresh);
      window.removeEventListener('okur-db-cleared',refresh);
    };
  },[]);
  function apply(action:number|'clear'){
    try {
      if(action==='clear'){
        clearDatabaseCache();
        show(3);
        setNotice('Özel arşivin önbelleği temizlendi.');
      } else {
        setDatabaseCacheLimit(action);
        setNotice('');
      }
    } catch {
      setCache(databaseStorage());
      setNotice('Depolama alanına erişilemedi. Tekrar deneyin.');
    }
    ask(null);
  }
  return <section className="offline-storage">
    <h2><HardDrive size={22} aria-hidden/>Çevrimdışı arşiv</h2>
    {!cache?<small>Özel arşivin önbelleğine erişilemiyor.</small>:<>
      <div className="offline-usage">
        <span>{cache.games.length} oyun · {cache.searches} arama</span>
        <span>{size(cache.used)} / {size(cache.limit)}</span>
      </div>
      <progress value={Math.min(cache.used,cache.limit)} max={cache.limit}
        aria-label="Özel arşivde kullanılan alan" aria-valuetext={size(cache.used)}/>
      <div className="offline-limits" role="group" aria-label="Önbellek sınırı">
        {databaseCacheLimits.map(limit=><button key={limit} type="button"
          aria-pressed={cache.limit===limit} disabled={pending!==null}
          onClick={()=>cache.used>limit?ask(limit):apply(limit)}>
          {cache.limit===limit&&<Check size={15} aria-hidden/>}{size(limit)}
        </button>)}
      </div>
      <small>Özel arşivde açtığın oyunlar ve arama sonuçları burada saklanır. Alan dolunca en eski kayıtlar silinir.</small>
      {typeof pending==='number'&&<small role="alert">Sınır {size(pending)} olursa en eski kayıtlar silinecek. Devam edilsin mi?</small>}
      {pending==='clear'&&<small role="alert">Özel arşivdeki oyun ve aramaların cihazdaki kopyaları silinsin mi? Dergi, yer imleri ve okuma konumun korunur.</small>}
      {pending!==null&&<div className="offline-actions">
        <button type="button" autoFocus className="offline-cancel" onClick={()=>ask(null)}>Vazgeç</button>
        <button type="button" className="offline-confirm" onClick={()=>apply(pending)}>
          {pending==='clear'?'Temizle':'Sınırı düşür'}
        </button>
      </div>}
      {pending===null&&cache.used>0&&<button type="button" className="offline-clear" onClick={()=>ask('clear')}>
        <Trash2 size={16} aria-hidden/>Önbelleği temizle
      </button>}
      {notice&&<small role="status">{notice}</small>}
      {cache.games.length>0&&<div className="offline-games">
        <h3>Son indirilen oyunlar</h3>
        {cache.games.slice(0,shown).map(({id,white,black,date,year,event,round})=>{
          const when=/^\d{4}\.\d{2}\.\d{2}$/.test(date)?date.split('.').reverse().join('.'):year;
          const details=[known(event)&&event,when,known(round)&&'Tur '+round].filter(Boolean).join(' · ');
          return <Link key={id} to={'/veritabani/'+id+'/'} state={{offline:true}}>
            <span>{player(white)} – {player(black)}<small>{details}</small></span>
            <ChevronRight size={17} aria-hidden/>
          </Link>;
        })}
        {cache.games.length>shown&&<button type="button" onClick={()=>show(shown+6)}>
          <ChevronDown size={16} aria-hidden/>Daha fazla oyun
        </button>}
      </div>}
    </>}
  </section>;
}
