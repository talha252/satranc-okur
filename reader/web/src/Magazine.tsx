import {useLayoutEffect,useRef,type ReactNode} from 'react';
import {Link,useLocation} from 'react-router-dom';
import {ChevronLeft,ChevronRight,BookOpen,ListTree,AudioLines,Vibrate,PanelTop,ScrollText,BookOpenCheck} from 'lucide-react';
import {read,save} from './reading';
import {articlePath,type Article} from './data/articles';
import {portable} from './portable';
import {gestures} from './lib/page-turn';
import {fitPageArt} from './lib/page-fit';
import './magazine.css';

export type Mode='magazine'|'scroll'|'study';
export const modes=[['magazine','Dergi',BookOpen],['scroll','Akış',ScrollText],['study','Analiz',PanelTop]] as const;
export type Feedback = {animation:boolean;haptic:boolean;sound:boolean};
// v0.4 saved sound and haptics only. Keep both choices on upgrade.
export function turnPreferences():Feedback {
  const stored=read<Partial<Feedback>>('turn',{});
  return {animation:stored.animation!==false,haptic:stored.haptic!==false,sound:stored.sound!==false};
}
export function ModeControls({mode,choose,feedback,change}:{mode:Mode;choose:(m:Mode)=>void;feedback:Feedback;change:(f:Feedback)=>void}){
  return <>
    <div className="read-modes" role="group" aria-label="Okuma biçimi">
      {modes.map(([id,label,I])=><button key={id} aria-pressed={id===mode} onClick={()=>choose(id)}><I size={19}/>{label}</button>)}
    </div>
    {mode==='magazine' && <div className="turn-options">
      <button className="turn-motion" role="switch" aria-label="Sayfa çevirme animasyonu"
        aria-checked={feedback.animation} onClick={()=>change({...feedback,animation:!feedback.animation})}>
        <BookOpenCheck size={19}/><span>Sayfa animasyonu</span>
        <small>{!feedback.animation?'Anında':matchMedia('(prefers-reduced-motion:reduce)').matches?'Sistem kapattı':'Kıvrılarak'}</small><i/>
      </button>
      {!portable && ([['haptic','Titreşim',Vibrate],['sound','Sayfa sesi',AudioLines]] as const).map(([k,l,I])=>
        <button key={k} role="switch" aria-checked={feedback[k]} onClick={()=>change({...feedback,[k]:!feedback[k]})}>
          <I size={16}/>{l}<i/>
        </button>)}
    </div>}
  </>;
}
function feedback(){
  if(portable)return;
  const {haptic,sound}=turnPreferences();
  if(!(haptic||sound))return;
  void fetch('/page-turn?haptic='+Number(haptic)+'&sound='+Number(sound),{
    cache:'no-store',headers:{'X-Okur-Page':'1'}
  }).catch(()=>{});
}
type Spot={index:number;part:number;ratio:number;leaf?:number;size?:string;y?:number};
const visits=new Map<string,Spot>();
export function forgetVisit(key:string){ visits.delete(key); }
declare global {interface Window { svsCover?:()=>boolean }}
type Props={a:Article;cover?:ReactNode;settings:()=>void;contents:()=>void;animation:boolean;children:ReactNode;mark?:ReactNode;title:string;layoutId:string;resumeInline?:boolean};
export default function Magazine({a,cover,settings,contents,animation,children,mark,title,layoutId,resumeInline}:Props){
  const ref=useRef<HTMLDivElement>(null);
  const animate=useRef(animation);
  useLayoutEffect(()=>{animate.current=animation},[animation]);
  const location=useLocation();
  const home=!!cover;
  const path=articlePath(a);
  useLayoutEffect(()=>{
    const root=ref.current!;
    const get=(s:string)=>root.querySelector<HTMLElement>(s)!;
    const sheet=get('.folio-sheet'), jacket=get('.folio-jacket'),flow=get('.folio-flow'),windowBox=get('.folio-window');
    const mirror=get('.curl-copy'),shadow=get('.curl-shadow'),back=get('.curl-verso'),ghost=get('.curl-ink');
    const folio=get('.folio-number'), bar=get('.folio-bar'), next=get('.leaf-next') as HTMLButtonElement;
    const previous=get('.leaf-prev') as HTMLButtonElement, seek=get('.folio-track input') as HTMLInputElement;
    const nav=document.querySelector<HTMLElement>('.tabs');
    const progress=document.querySelector<HTMLElement>('.toolbar .progress');
    const min=home?-1:0;
    const historyKey=location.key;
    const posKey='position.'+path;
    const stored=read<Spot|null>(posKey,null);
    let initial=visits.get(historyKey)??(home&&!resumeInline&&!read('return-leaf',false)?null:stored);
    if(resumeInline && initial)visits.set(historyKey,initial);
    if(home)save('return-leaf',false);
    let page=min, count=1, stride=0, sizeKey='',ready=false,closed=false,resizeId=0;
    let animating=false, changed=false, layout='';
    let prepared:HTMLElement|undefined;
    const clamp=(v:number)=>Math.max(min,Math.min(count-1,v));
    function col(el:Element,part=0) {
      const pieces=Array.from(el.getClientRects());
      const box=pieces[Math.max(0,Math.min(pieces.length-1,Math.floor(part*pieces.length)))]??el.getBoundingClientRect();
      return Math.max(0,Math.floor((box.left-flow.getBoundingClientRect().left+2)/stride));
    }
    function blocks(){return flow.querySelector('[data-cp]')?.children}
    function spot():Spot{
      const ratio=page<0?0:(count===1?0:page/(count-1));
      let index=-1,part=0;
      if(page>=0){
        const list=blocks();
        const boundary=windowBox.getBoundingClientRect().left;
        if(list)for(let i=0;i<list.length;i++){
          const item=list[i];
          const rect=item.getBoundingClientRect();
          if(!rect.width||rect.right<=boundary+1)continue;
          if(rect.left<boundary+stride-3){
            index=i;
            const pieces=Array.from(item.getClientRects());
            const piece=pieces.findIndex(r=>r.right>boundary+1);
            part=piece>0?piece/Math.max(1,pieces.length):0;
          }
          break;
        }
      }
      return {leaf:page,size:sizeKey,ratio,index,part,y:page>0?1:0};
    }
    function remember(){
      const state=spot();
      if(visits.size>100)visits.delete(visits.keys().next().value);
      visits.set(historyKey,state);
      if(page<0)return;
      save(posKey,{...state,inline:home});
      save('last',path);
    }
    function show(n:number){
      page=clamp(n);
      const front=page<0;
      root.dataset.leaf=String(page+1);
      root.dataset.pages=String(count);
      root.dataset.open=String(!front);
      jacket.inert=!front;
      sheet.inert=front;
      if(nav && home){
        nav.inert=!front;
        nav.classList.toggle('quiet',!front);
        nav.classList.toggle('at-cover',front);
      }
      flow.style.transform='translate3d('+(-Math.max(0,page)*stride)+'px,0,0)';
      const pos=Math.max(1,page+1);
      folio.textContent=pos+' / '+count;
      seek.max=String(count);
      seek.value=String(pos);
      seek.setAttribute('aria-valuetext',pos+' / '+count);
      bar.style.transform='scaleX('+(front?0:pos/count)+')';
      if(progress)progress.style.transform='scaleX('+(pos/count)+')';
      previous.disabled=page<=min;
      next.disabled=page>=count-1;
    }
    function land(n:number,sound=true){
      const old=page;
      show(n);
      if(old!==page){
        changed=true;
        initial=spot();
        remember();
        if(sound)feedback();
      }
    }
    function measure(){
      if(closed||animating)return;
      const old=visits.get(historyKey)??initial;
      const w=flow.getBoundingClientRect().width;
      if(w<1)return;
      const gap=parseFloat(getComputedStyle(flow).columnGap);
      stride=w+gap;
      const geometry=[stride,flow.clientHeight,layoutId].join('/');
      if(geometry!==layout){
        layout=geometry;
        prepared=undefined;
        fitPageArt(flow,stride);
      }
      // Chrome rounds scrollWidth to an integer, but column widths can be fractional.
      count=Math.max(1,Math.round((flow.scrollWidth+gap)/stride));
      sizeKey=['v2',w.toFixed(1),flow.clientHeight,layoutId,count,home].join('/');
      let desired=page;
      const id=location.hash.slice(1).replace(/-hamle-\d+$/,'');
      const target=id && document.getElementById(id);
      // Keep the original paragraph anchor while trying different layouts.
      // Re-saving the top of each reflowed page would drift backwards on every change.
      if(!changed && !visits.has(historyKey) && target && flow.contains(target))desired=col(target);
      else if(old){
        const block=blocks()?.[old.index];
        if(old.leaf===-1)desired=min;
        else if(old.size===sizeKey && old.leaf!==undefined)desired=old.leaf;
        else if(block?.getClientRects().length)desired=col(block,old.part);
        else desired=Math.round(old.ratio*(count-1));
      }
      show(desired);
      if(changed || (!ready && !home && !stored && !location.hash))remember();
      ready=true;
    }
    function reflow(){
      cancelAnimationFrame(resizeId);
      resizeId=requestAnimationFrame(measure);
    }
    // A clone is inert and lives only while a sheet is in motion. Only
    // the live reader handles links, remembers progress or receives events.
    function snapshot(node:HTMLElement){
      const copy=node.cloneNode(true) as HTMLElement;
      copy.removeAttribute('id');
      copy.querySelectorAll('[id]').forEach(n=>n.removeAttribute('id'));
      copy.querySelectorAll('video,iframe,script,input').forEach(n=>n.remove());
      copy.removeAttribute('inert');
      copy.style.visibility='visible';
      copy.classList.add('curl-snapshot');
      return copy;
    }
    function start(dir:number){
      const before=page, after=clamp(page+dir);
      if(!ready || after===before)return null;
      animating=true;
      const original=page<0?jacket:sheet;
      // Build the text layer during idle time. A swipe usually needs
      // only a new column offset, not a second copy of the full article.
      const copy=page>=0 && prepared?prepared:snapshot(original);
      if(page>=0){
        prepared=copy;
        copy.querySelector<HTMLElement>('.folio-flow')!.style.transform=flow.style.transform;
        copy.querySelector<HTMLElement>('.folio-number')!.textContent=folio.textContent;
        copy.querySelector<HTMLElement>('.folio-bar')!.style.transform=bar.style.transform;
      }
      mirror.replaceChildren(copy);
      // Printed ink showing through the reverse uses the actual visible page.
      if(copy.childElementCount && (page<0 || copy.querySelectorAll('*').length<360)){
        const impression=copy.cloneNode(true) as HTMLElement;
        impression.querySelectorAll('button,input,.folio-foot').forEach(n=>n.remove());
        ghost.replaceChildren(impression);
      }
      root.classList.add('turning');
      show(after);
      nav?.classList.toggle('turn-away',home);
      return {face:mirror,shadow,back,finish(commit:boolean){
        animating=false;
        show(before);
        if(commit)land(after);
        root.classList.remove('turning');
        nav?.classList.remove('turn-away');
        mirror.replaceChildren();ghost.replaceChildren();
        if(!closed)reflow();
      }};
    }
    const instant=()=>!animate.current || matchMedia('(prefers-reduced-motion:reduce)').matches;
    const gesture=gestures(root,{start,jump:dir=>land(page+dir),instant,contents});
    const go=(event:Event)=>{
      const target=(event.target as Element).closest<HTMLElement>('[data-turn],.cover .cta,.cover-image,.endnote button,.folio-home');
      if(!target || !root.contains(target))return;
      event.preventDefault();event.stopPropagation();
      if(target.matches('.folio-home,.endnote button')){
        gesture.cancel();land(target.matches('.folio-home')?min:0);
      }else gesture.turn(target.dataset.turn==='prev'?-1:1);
    };
    const onFragment=(event:Event)=>{
      const elem=(event as CustomEvent<HTMLElement>).detail;
      if(elem && flow.contains(elem)){gesture.cancel();land(col(elem))}
    };
    const onSeek=()=>{gesture.cancel();land(+seek.value-1,false)};
    const focus=(event:FocusEvent)=>{
      const target=event.target as HTMLElement;
      if(!animating && flow.contains(target) && target.matches(':focus-visible')){
        const n=col(target);
        if(n!==page)land(n,false);
      }
    };
    const handleCover=()=>{
      if(animating){gesture.cancel();return true;}
      if(!home||page<0)return false;
      if(page===0)gesture.turn(-1);else land(-1);
      return true;
    };
    if(home)window.svsCover=handleCover;
    root.addEventListener('click',go,true);
    root.addEventListener('folio-target',onFragment);
    root.addEventListener('focusin',focus);
    seek.addEventListener('input',onSeek);
    seek.addEventListener('change',feedback);
    const onResize=()=>{gesture.cancel();reflow()};
    const observer=new ResizeObserver(reflow);
    observer.observe(windowBox);
    const warm=window.setTimeout(()=>{
      if(!closed && !prepared && !animating && !instant())
        prepared=snapshot(sheet);
    },500);
    const invalidate=()=>{layout='';prepared=undefined;if(!animating)reflow()};
    const contentObserver=new MutationObserver(invalidate);
    contentObserver.observe(flow,{childList:true,subtree:true,attributes:true,attributeFilter:['open']});
    const onLoad=(event:Event)=>{
      // Thumbnails already reserve an aspect ratio. Loading their pixels
      // changes the curl snapshot, but cannot move a page boundary.
      prepared=undefined;
      if(event.target instanceof HTMLImageElement && !event.target.closest('span.relative'))invalidate();
    };
    flow.addEventListener('load',onLoad,true);
    window.addEventListener('resize',onResize);
    window.addEventListener('okur-insets',onResize);
    document.fonts.ready.then(()=>{if(!closed)invalidate()});
    measure();
    return ()=>{
      closed=true;
      clearTimeout(warm);prepared=undefined;
      if(window.svsCover===handleCover)delete window.svsCover;
      gesture.dispose();
      cancelAnimationFrame(resizeId);
      root.removeEventListener('click',go,true);
      root.removeEventListener('focusin',focus);
      root.removeEventListener('folio-target',onFragment);
      flow.removeEventListener('load',onLoad,true);
      seek.removeEventListener('input',onSeek);
      seek.removeEventListener('change',feedback);
      window.removeEventListener('resize',onResize);
      window.removeEventListener('okur-insets',onResize);
      observer.disconnect();contentObserver.disconnect();
      if(nav && home){nav.inert=false;nav.classList.remove('quiet','at-cover','turn-away')}
    };
    // resumeInline is consumed on mount and must not reset a restored page.
  },[location.key,location.hash,path,layoutId,home,contents]);
  return <div ref={ref} className={'folio '+(home?'folio-issue':'folio-article')} data-open={home?'false':'true'}>
    <div className="folio-jacket">{cover}</div>
    <div className="folio-sheet">
      {home && <div className="folio-head">
        <button className="icon folio-home" aria-label="Kapağa dön"><ChevronLeft size={22}/></button>
        <Link to={path} className="run-title">{title}</Link>
        {mark}<button className="icon aa" onClick={settings} aria-label="Okuma ayarları">Aa</button>
      </div>}
      <div className="folio-window">
        <div className="folio-flow">{children}</div>
      </div>
      <div className="folio-foot">
        <button className="icon leaf-prev" aria-label="Önceki sayfa" data-turn="prev"><ChevronLeft size={20}/></button>
        <button className="folio-index" aria-label="İçindekiler" aria-haspopup="dialog" onClick={contents}><ListTree size={20}/></button>
        <label className="folio-track"><span><i className="folio-bar"/></span>
          <input type="range" min="1" max="1" aria-label="Sayfaya git" defaultValue="1"/>
        </label>
        <span className="folio-number" role="status" aria-label="Sayfa"/>
        <button className="icon leaf-next" aria-label="Sonraki sayfa" data-turn="next"><ChevronRight size={20}/></button>
      </div>
    </div>
    <div aria-hidden="true" ref={node=>{if(node)node.inert=true}} className="curl-overlay">
      <div className="curl-shadow"/>
      <div className="curl-copy"/>
      <div className="curl-lift"><div className="curl-verso"><div className="curl-ink"/></div></div>
    </div>
  </div>
}
