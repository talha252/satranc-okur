import { asset } from './portable';
import {useLayoutEffect, useMemo, useRef, useState, type PointerEvent} from 'react';
import {Link} from 'react-router-dom';
import {ArrowUpRight, BookOpen, ChevronLeft, ChevronRight, List, Search, X} from 'lucide-react';
import {articlePath, issueOf, type Article} from './data/articles';
import {chapters, edition, editions, issueLabel, minutes, photo, searchArticles} from './catalog';
import {read} from './reading';
import './quick-contents.css';

// On a scrolling surface only this small handle owns the vertical gesture.
function usePull<T extends HTMLElement>(action:()=>void, direction:1|-1) {
  const ref=useRef<T>(null);
  const start=useRef<{id:number;x:number;y:number}|null>(null);
  useLayoutEffect(()=>{
    const element=ref.current;
    if (!element) return;
    const consume=(e:TouchEvent)=>{
      if(start.current && e.touches.length===1 && e.cancelable)e.preventDefault();
    };
    element.addEventListener('touchmove',consume,{passive:false});
    return ()=>element.removeEventListener('touchmove',consume);
  },[]);
  return {
    ref,
    onPointerDown(e:PointerEvent<HTMLElement>) {
      if(!e.isPrimary || e.button!==0){start.current=null;return}
      start.current={id:e.pointerId,x:e.clientX,y:e.clientY};
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerUp(e:PointerEvent<HTMLElement>) {
      const old=start.current;
      start.current=null;
      if(!old || e.pointerId!==old.id)return;
      const dy=(e.clientY-old.y)*direction;
      if(dy>42 && dy>Math.abs(e.clientX-old.x)*1.2)action();
    },
    onPointerCancel(){start.current=null},
    onLostPointerCapture(e:PointerEvent<HTMLElement>){if(e.target===e.currentTarget)start.current=null}
  };
}

export function ArticleNav({a,open,pullUp,inline}:{a:Article;open:()=>void;pullUp:()=>void;inline:boolean}){
  const pull=usePull<HTMLButtonElement>(pullUp,-1);
  const ref=useRef<HTMLElement>(null);
  const {cover,issue}=edition(issueOf(a));
  const sequence=a.unlisted?chapters:[cover,...issue];
  const index=sequence.findIndex(item=>item.slug===a.slug);
  const unit=a.unlisted?'bölüm':'yazı';
  useLayoutEffect(()=>{
    const nav=ref.current!;
    if(!inline){nav.hidden=false;return}
    const cover=document.querySelector('.cover');
    const story=document.getElementById('yazi');
    const check=()=>{nav.hidden=!!cover && cover.getBoundingClientRect().bottom>innerHeight*.32 ||
      !!story && story.getBoundingClientRect().bottom<innerHeight*.35};
    check();
    window.addEventListener('scroll',check,{passive:true});
    window.addEventListener('resize',check);
    return ()=>{window.removeEventListener('scroll',check);window.removeEventListener('resize',check)};
  },[inline,a]);
  function step(offset:-1|1){
    const next=index<0?null:sequence[index+offset];
    const label=offset===1?'Sonraki':'Önceki';
    const text=<>{offset<0 && <ChevronLeft size={19} aria-hidden/>}{label}
      {offset>0 && <ChevronRight size={19} aria-hidden/>}</>;
    if(!next)return <button disabled aria-label={label+' '+unit}>{text}</button>;
    return <Link to={articlePath(next)} aria-label={label+' '+unit+' · '+next.title} title={next.title}>{text}</Link>;
  }
  return <nav className={'article-nav'+(inline?' inline-pull':'')} ref={ref}
    aria-label={a.unlisted?'Kitap bölümleri':'Yazılar arasında gezin'}>
    {step(-1)}
    <button type="button" {...pull} className="contents-pull"
      aria-haspopup="dialog" aria-label="İçindekiler" onClick={open}>
      <List size={17} aria-hidden/>
      <span aria-live="polite">{index<0?'Liste':<>{index+1} <i>/</i> {sequence.length}</>}</span>
    </button>
    {step(1)}
  </nav>;
}

function Row({a,current,close,all}:{a:Article;current:boolean;close:()=>void;all:boolean}){
  const path=articlePath(a);
  const percentage=Math.min(100,Math.max(0,Math.round(read('position.'+path,{ratio:0}).ratio*100)));
  const src=a.unlisted?'':photo(a);
  const title=a.id==='ia-giris'?'Önsöz ve giriş':a.title;
  const num=a.unlisted?chapters.indexOf(a)+1:0;
  return <Link className="quick-row" to={path} aria-current={current?'page':undefined}
    onClick={e=>{
      if(e.ctrlKey || e.metaKey || e.shiftKey || e.altKey)return;
      if(current)e.preventDefault();
      close();
    }}>
    <span className="quick-photo" aria-hidden>
      {num?String(num).padStart(2,'0'):<BookOpen size={21}/>}
      {src && <img src={asset(src)} alt="" loading="lazy" onError={e=>{e.currentTarget.hidden=true}}/>}
    </span>
    <span className="quick-words">
      <strong>{title}</strong>
      <small>{all && editions.length>1 && !a.unlisted && issueLabel(issueOf(a))+' · '}
        {a.unlisted?'Satranca İlk Adım':a.author} · {minutes(a)}</small>
    </span>
    {current?<BookOpen className="quick-here" size={19} aria-label="Şu an okuyorsun"/>:
      percentage>0?<span className="quick-percent" aria-label={'Okunan yüzde '+percentage}>%{percentage}</span>:
      <ChevronRight size={16}/>}
  </Link>;
}

type Props={
  a:Article;
  inline:boolean;
  close:()=>void;
  side?:'left'|'right';
  others?:boolean;
  onContents?:()=>void;
};
export default function QuickContents({a,inline,close,side,others=false,onContents}:Props){
  const dialog=useRef<HTMLDialogElement>(null);
  const input=useRef<HTMLInputElement>(null);
  const list=useRef<HTMLDivElement>(null);
  const grip=usePull<HTMLDivElement>(close,1);
  const dismiss=()=>{
    const d=dialog.current;
    if(!d || !side || !d.matches('.reader[data-curl=true] .quick-contents') ||
       matchMedia('(prefers-reduced-motion: reduce)').matches) return close();
    if(d.hasAttribute('data-leaving'))return;
    d.setAttribute('data-leaving','');
    const out=d.animate([{transform:getComputedStyle(d).transform},
      {transform:side==='left'?'translateX(-100%)':'translateX(100%)'}],
      {duration:165,easing:'ease-in',fill:'forwards'});
    out.onfinish=()=>{if(d.open)close()};
  };
  const [query,setQuery]=useState('');
  const [active]=useState(()=>!inline||!!document.querySelector('.folio[data-open="true"]')||scrollY>=innerHeight*.68);
  const {id,cover,issue}=edition(issueOf(a));
  const entries=[cover,...issue];
  // A chapter belongs to its book's main entry in the issue.
  const alternatives=others ? entries.filter(item=>item.slug!==a.slug &&
    !(a.unlisted && a.slug.startsWith(item.slug+'/'))) : [];
  const searching=!others && !!query.trim();
  const results=useMemo(()=>query.trim()?searchArticles(query):[],[query]);
  useLayoutEffect(()=>{
    const d=dialog.current!;
    const previous=document.body.style.overflow;
    const trigger=document.activeElement as HTMLElement|null;
    document.body.style.overflow='hidden';
    d.showModal();
    return ()=>{
      d.close();
      document.body.style.overflow=previous;
      if(trigger?.isConnected)trigger.focus({preventScroll:true});
    };
  },[]);
  useLayoutEffect(()=>{
    const scroller=list.current!;
    const current=scroller.querySelector<HTMLElement>('[aria-current="page"]');
    // Keep the current entry in view without cutting a headline in half at the top.
    const top=current ? Math.max(0,current.offsetTop-scroller.clientHeight*.35) : 0;
    const start=Array.from(scroller.querySelectorAll<HTMLElement>(':scope > *')).find(el=>el.offsetTop>=top);
    scroller.scrollTop=searching || !current ? 0 : (start?.offsetTop ?? top);
  },[query,searching,others]);
  // A return swipe can start on a row. Never follow that link after a drag.
  useLayoutEffect(()=>{
    const d=dialog.current!;
    if(!side)return;
    const direction=side==='left'?-1:1;
    let start:{x:number;y:number;id:number}|null=null;
    let dragged=0;
    const reset=()=>{
      start=null;
      dragged=0;
      d.style.removeProperty('transform');
    };
    const down=(e:TouchEvent)=>{
      reset();
      if(e.touches.length!==1 || (visualViewport?.scale??1)>1.05 ||
        (e.target instanceof Element && e.target.closest('input,button')))return;
      const t=e.touches[0];
      start={x:t.clientX,y:t.clientY,id:t.identifier};
    };
    const move=(e:TouchEvent)=>{
      if(!start)return;
      const t=e.touches[0];
      if(e.touches.length!==1 || t.identifier!==start.id)return reset();
      const dx=(t.clientX-start.x)*direction,dy=Math.abs(t.clientY-start.y);
      if(!dragged && (dy>10 && dy>dx || dx < -10))return reset();
      if(!dragged && (dx<12 || dx<dy*1.6))return;
      if(e.cancelable)e.preventDefault();
      dragged=Math.max(1,Math.min(dx,d.clientWidth));
      if(d.matches('.reader[data-curl=true] .quick-contents') &&
         !matchMedia('(prefers-reduced-motion: reduce)').matches)
        d.style.transform='translateX('+direction*dragged+'px)';
    };
    const up=(e:TouchEvent)=>{
      if(!dragged)return reset();
      if(e.cancelable)e.preventDefault();
      if(dragged>Math.min(82,d.clientWidth*.2))dismiss();
      else if(d.style.transform)d.animate([{transform:d.style.transform},{transform:'none'}],
        {duration:140,easing:'ease-out'});
      reset();
    };
    d.addEventListener('touchstart',down,{passive:true});
    d.addEventListener('touchmove',move,{passive:false});
    d.addEventListener('touchend',up,{passive:false});
    d.addEventListener('touchcancel',reset);
    return ()=>{
      d.removeEventListener('touchstart',down);
      d.removeEventListener('touchmove',move);
      d.removeEventListener('touchend',up);
      d.removeEventListener('touchcancel',reset);
    };
  },[side]);
  const row=(item:Article)=><Row a={item} key={item.slug} current={active && a.slug===item.slug} all={searching} close={close}/>;
  return <dialog className={others?'quick-contents other-articles':'quick-contents'} aria-labelledby="quick-title" ref={dialog}
    data-side={side}
    onCancel={e=>{e.preventDefault();dismiss()}}
    onClick={e=>{if(e.target===dialog.current)dismiss()}}>
    <div className="quick-body">
      {!side && <div className="contents-grip" {...grip} aria-hidden><i/></div>}
      <div className="quick-title">
        <h2 id="quick-title" aria-live="polite">{others?'Diğer yazılar':'İçindekiler'}</h2>
        {!others && <Link to={'/sayilar/?sayi='+id} onClick={close} aria-label="Sayılar ve içindekiler">
          {issueLabel(id)} <ArrowUpRight size={15}/>
        </Link>}
        <button className="icon" onClick={dismiss} aria-label="Kapat"><X size={22}/></button>
      </div>
      {others ? <div className="other-summary">
        <span>{issueLabel(id)} · {alternatives.length} yazı</span>
        {onContents ? <button type="button" onClick={onContents}>
          <List size={17} aria-hidden/> İçindekiler
        </button> : <Link to={'/sayilar/?sayi='+id} onClick={close}>İçindekiler</Link>}
      </div> : <label className="quick-search">
        <Search size={19}/>
        <input type="search" ref={input} aria-label="Yazılarda ara" enterKeyHint="search" maxLength={120}
          autoComplete="off" value={query} placeholder="Yazı, yazar veya konu"
          onKeyDown={e=>{if(e.key==='Enter')input.current?.blur()}}
          onChange={e=>setQuery(e.target.value)}/>
        {query && <button className="icon" aria-label="Aramayı temizle"
          onClick={()=>{setQuery('');input.current?.focus()}}><X size={18}/></button>}
      </label>}
      <div className="quick-list" ref={list}>
        {others ? (alternatives.length ? alternatives.map(row) :
            <p role="status">Bu sayıda başka yazı yok.</p>) :
          searching ? (results.length?results.map(row):
            <p role="status">Eşleşen yazı bulunamadı.</p>) :
          <>
            {entries.map(row)}
            {!!chapters.length && <>
              <h3>Satranca İlk Adım</h3>
              {chapters.map(row)}
            </>}
          </>}
      </div>
    </div>
  </dialog>
}
