import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowUpRight, BookOpen, Calendar, ChevronLeft, ChevronRight, CloudOff,
  Database, MapPin, RefreshCw, Search, UserRound, UsersRound,
} from 'lucide-react';
import { databaseStats, searchDatabase, type DatabaseFilters } from './lib/okur-db';
import './database-search.css';

const fields = [
  ['player', 'Oyuncu', 'Karpov', UserRound],
  ['opponent', 'Rakip', 'Timman', UsersRound],
  ['event', 'Turnuva / yer', 'Havana', MapPin],
  ['year', 'Yıl', '1967', Calendar],
  ['eco', 'ECO', 'E56', BookOpen],
] as const;
const examples = [
  ['Carlsen – Anand', '2013', '?player=Carlsen&opponent=Anand&year=2013&event=Chennai'],
  ['Karpov – Timman', '1993', '?player=Karpov&opponent=Timman&year=1993&event=FIDE-Wch'],
  ['Timman · Mar del Plata', '1982', '?player=Timman&event=Mar+del+Plata&year=1982'],
];
const size = 24;
type Results = Awaited<ReturnType<typeof searchDatabase>>;
const display = (s:string) => s.replace(/^([^,]+),\s*(.+)$/, '$2 $1');
const known = (s:string) => s && !/^[?\s-]+$/.test(s);

function filters(search:string) {
  const params = new URLSearchParams(search);
  const query = new URLSearchParams();
  for (const [name] of fields) {
    let value = (params.get(name) || '').trim();
    if (name==='eco') value = value.toUpperCase();
    if (value) query.set(name,value);
  }
  const offset = Number(params.get('offset'));
  const start = Number.isInteger(offset) && offset>0 && offset<=50000 && offset%size===0 ? offset : 0;
  const request:DatabaseFilters = {...Object.fromEntries(query), limit:size, offset:start};
  return {query, start, request, active:!!query.toString()};
}

function Game({item,returnTo}:{item:Results['items'][number];returnTo:string}) {
  const {white,black,id,event,site,year,date,round,eco,result} = item;
  const when = /^\d{4}\.\d{2}\.\d{2}$/.test(date) ? date.split('.').reverse().join('.') : year;
  const where = [event,site!==event && !/^https?:/i.test(site) && site].filter(known).join(' · ');
  const label = [when,known(round) && 'Tur '+round,known(eco) && eco].filter(Boolean).join(' · ');
  return <Link className="database-result" to={'/veritabani/'+id+'/'} state={{returnTo}}>
    <span>
      <strong><i aria-hidden/>{display(white)}</strong>
      <strong><i aria-hidden/>{display(black)}</strong>
      {where && <small>{where}</small>}
      <small>{label}</small>
    </span>
    <b>{result.replace(/1\/2/g,'½').replace('-','–')}</b>
    <ChevronRight size={17} aria-hidden/>
  </Link>;
}

function ResultsList({search,returnTo,onPage}:{search:string;returnTo:string;onPage:(offset:number)=>void}) {
  const {request,start} = useMemo(()=>filters(search),[search]);
  const [retry, setRetry] = useState(0);
  const [busy,setBusy] = useState(true);
  const [error,setError] = useState(0);
  const [data,setData] = useState<Results>();
  useEffect(()=>{
    const ctl = new AbortController();
    setBusy(true);
    setError(0);
    searchDatabase(request,ctl.signal,retry>0).then(response=>{
      if (!ctl.signal.aborted) setData(response);
    }).catch(err=>{
      if (!ctl.signal.aborted) setError(err?.status || 503);
    }).finally(()=>{
      if (!ctl.signal.aborted) setBusy(false);
    });
    return ()=>ctl.abort();
  },[request,retry]);
  const count = data?.items.length || 0;
  const problem = error===429 ? 'Çok sık arama yapıldı. Biraz bekleyip tekrar dene.'
    : error===400 ? 'Arama alanlarını kontrol et. Oyuncu soyadıyla aramayı deneyebilirsin.'
    : 'Arşive ulaşılamadı. İnternet bağlantını kontrol et.';
  return <section className="database-results" aria-label="Arama sonuçları" aria-busy={busy}>
    <div className="database-summary">
      <h2>Sonuçlar</h2>
      {count>0 && <span>{!start && !data.more ? count+' oyun' : (start+1)+'–'+(start+count)}</span>}
      {data?.cached && <small>Önbellekten</small>}
      {data && <button type="button" aria-label="Sonuçları yenile" className="icon"
        disabled={busy} onClick={()=>setRetry(n=>n+1)}><RefreshCw size={17}/></button>}
    </div>
    <div role="status">
      {busy ? <p>Oyunlar aranıyor…</p> : error ? <>
        <p>{problem}</p>
        <button type="button" className="database-retry" onClick={()=>setRetry(n=>n+1)}>
          <RefreshCw size={16}/> Yeniden dene
        </button>
      </> : !count && <p>Eşleşen oyun bulunamadı. Daha az filtreyle tekrar dene.</p>}
    </div>
    {data?.items.map(item=><Game key={item.id} item={item} returnTo={returnTo}/>)}
    {data && (start>0 || data.more) && <nav className="database-pager" aria-label="Sonuç sayfaları">
      <button aria-label="Önceki sayfa" disabled={!start} onClick={()=>onPage(start-size)}>
        <ChevronLeft size={18}/> Önceki
      </button>
      <span>Sayfa {start/size+1}</span>
      <button aria-label="Sonraki sayfa" disabled={!data.more || start+size>50000} onClick={()=>onPage(start+size)}>
        Sonraki <ChevronRight size={18}/>
      </button>
    </nav>}
  </section>;
}

export default function DatabaseSearch() {
  const {search,pathname} = useLocation();
  const navigate = useNavigate();
  const {query,active} = useMemo(()=>filters(search),[search]);
  const [stats,setStats] = useState<Awaited<ReturnType<typeof databaseStats>>>();
  const [offline,setOffline] = useState(false);
  const [empty,setEmpty] = useState(false);
  const [submission,submit] = useState(0);
  const scroll = useRef(false);
  const form = useRef<HTMLFormElement>(null);
  useEffect(()=>{
    const ctl = new AbortController();
    databaseStats(ctl.signal).then(value=>{
      if (!ctl.signal.aborted) setStats(value);
    }).catch(()=>{if(!ctl.signal.aborted)setOffline(true)});
    return ()=>ctl.abort();
  },[]);
  useEffect(()=>{
    setEmpty(false);
    if (scroll.current && active) {
      document.querySelector('.database-results')?.scrollIntoView({block:'start'});
    }
    scroll.current=false;
  },[search,submission,active]);
  function go(next:URLSearchParams,replace=false) {
    scroll.current=true;
    const url='?'+next;
    if (url===search) submit(n=>n+1);
    else navigate(pathname+url,{replace});
  }
  function send(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data=new FormData(e.currentTarget);
    const next=new URLSearchParams();
    for (const [name] of fields) {
      const value=String(data.get(name) || '').trim();
      if(value)next.set(name,name==='eco'?value.toUpperCase():value);
    }
    if (!next.toString()) {
      setEmpty(true);
      form.current?.querySelector('input')?.focus();
      return;
    }
    (document.activeElement as HTMLElement)?.blur();
    go(next);
  }
  function changePage(offset:number) {
    const next = new URLSearchParams(query);
    if(offset)next.set('offset',String(offset));
    go(next,true);
  }
  function clear() {
    setEmpty(false);
    if(search)navigate(pathname,{replace:true});
    else form.current?.reset();
  }
  return <div className="pad database-search">
    <h1>Oyun arşivi</h1>
    <div className="database-info">
      {offline ? <CloudOff size={16}/> : <Database size={16}/>}
      {stats ? stats.count.toLocaleString('tr-TR')+' oyun'+(stats.cached?' · Önbellekten':'')
        : offline ? 'İnternet bağlantını kontrol et' : 'Satranç Okur'}
    </div>
    <form key={search} role="search" ref={form} onSubmit={send} onInput={()=>setEmpty(false)} autoComplete="off">
      {fields.map(([key,title,placeholder,Icon])=><label key={key} className={'database-'+key}>
        <span><Icon size={15} aria-hidden/>{title}</span>
        <input type="text" name={key} aria-label={title} defaultValue={query.get(key)||''}
          placeholder={placeholder} spellCheck={false} autoCapitalize={key==='eco'?'characters':'words'}
          enterKeyHint="search" inputMode={key==='year'?'numeric':'text'}
          maxLength={key==='year'?4:key==='eco'?3:90}
          pattern={key==='year'?'[0-9]{4}':key==='eco'?'[A-Ea-e][0-9]{2}':undefined}
          title={key==='year'?'Dört basamaklı yıl':key==='eco'?'A00 ile E99 arasında açılış kodu':undefined}/>
      </label>)}
      {empty && <p role="alert">En az bir alan doldur.</p>}
      <div className="database-actions">
        <button type="button" onClick={clear}>Temizle</button>
        <button type="submit"><Search aria-hidden size={18}/>Oyun ara</button>
      </div>
    </form>
    {active ? <ResultsList key={search+'|'+submission} search={search} returnTo={pathname+search} onPage={changePage}/>
      : <nav className="database-examples" aria-label="Örnek aramalar">
        <h2>Örnek aramalar</h2>
        {examples.map(([title,year,params])=><Link key={params} to={pathname+params}
          onClick={()=>{scroll.current=true}}>
          {title}<span>{year}</span><ArrowUpRight size={17} aria-hidden/>
        </Link>)}
      </nav>}
    <p className="database-tip">Yeni aramalar için internet bağlantısı gerekir.
      {stats?.added>0 && <> 2008–2019 arşivine {stats.added.toLocaleString('tr-TR')} oyun eklendi.</>}</p>
  </div>;
}
