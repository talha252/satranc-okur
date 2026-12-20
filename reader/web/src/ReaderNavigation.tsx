import {useLayoutEffect, useRef} from 'react';
import {ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ChevronRight, CircleHelp, Settings2, X} from 'lucide-react';
import type {Mode} from './Magazine';
import './reader-navigation.css';

export function startReading() {
  document.getElementById('yazi')?.scrollIntoView({
    behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
  });
}

function consumesSwipe(target: Element, main: Element) {
  if (target.closest('button,input,textarea,select,label,dialog,video,audio,iframe,canvas,[contenteditable=true],[role=slider],.analysis-page,.study-dock,.pal-board,.cg-wrap,.chessboard,.cp-board,.game-player,.fen-diagram,.fen-container,.board-wrap,.board-toolbar,.inline-play,pgn-study,.quick-contents')) return true;
  for (let el: Element | null = target; el && el !== main; el = el.parentElement) {
    if (el.scrollWidth > el.clientWidth + 2 && /auto|scroll/.test(getComputedStyle(el).overflowX))
      return true;
  }
  return false;
}

// Do not take over vertical gestures, OS navigation, zoom or board interactions.
// Page turns in Dergi have their own recognizer.
export function useReaderSwipes(
  enabled: boolean, inline: boolean, locationKey: string,
  contents: () => void, others: () => void,
) {
  useLayoutEffect(() => {
    const main = document.querySelector<HTMLElement>('.reader main');
    if (!enabled || !main) return;
    let gesture: {id:number; x:number; y:number; time:number; scroll:number; front:boolean} | null = null;
    function cancel() { gesture = null; }
    function start(e: TouchEvent) {
      cancel();
      if (e.touches.length !== 1 || e.defaultPrevented || !(e.target instanceof Element) ||
          document.querySelector('dialog[open]') || (visualViewport?.scale ?? 1) > 1.05 ||
          window.getSelection()?.isCollapsed === false || consumesSwipe(e.target, main!)) return;
      const t = e.touches[0];
      const cover = inline ? document.querySelector('.cover') : null;
      const front = !!cover && (cover.contains(e.target) || cover.getBoundingClientRect().bottom > innerHeight * .45);
      gesture = {id:t.identifier, x:t.clientX, y:t.clientY, time:e.timeStamp, scroll:scrollY, front};
    }
    function move(e: TouchEvent) {
      if (!gesture) return;
      const t = e.touches[0];
      if (e.touches.length !== 1 || t.identifier !== gesture.id) return cancel();
      const dy = Math.abs(t.clientY - gesture.y);
      if (dy > 12 && dy > Math.abs(t.clientX - gesture.x)) cancel();
    }
    function end(e: TouchEvent) {
      const s = gesture;
      cancel();
      if (!s || e.touches.length || e.defaultPrevented || e.timeStamp - s.time > 1100 ||
          Math.abs(scrollY - s.scroll) > 12 || window.getSelection()?.isCollapsed === false ||
          document.querySelector('dialog[open]')) return;
      const t = e.changedTouches[0];
      if (!t || t.identifier !== s.id) return;
      const dx = t.clientX - s.x;
      const dy = t.clientY - s.y;
      if (Math.abs(dx) < Math.min(86, Math.max(48, innerWidth * .14)) ||
          Math.abs(dx) < 1.65 * Math.abs(dy)) return;
      // Prevent the synthetic tap on the cover link only for a completed swipe.
      if (e.cancelable) e.preventDefault();
      if (dx > 0) contents();
      else if (s.front) startReading();
      else others();
    }
    main.addEventListener('touchstart', start, {passive:true});
    main.addEventListener('touchmove', move, {passive:true});
    main.addEventListener('touchend', end, {passive:false});
    main.addEventListener('touchcancel', cancel);
    return () => {
      main.removeEventListener('touchstart', start);
      main.removeEventListener('touchmove', move);
      main.removeEventListener('touchend', end);
      main.removeEventListener('touchcancel', cancel);
    };
  }, [enabled, inline, locationKey, contents, others]);
}

export function GuideLink({open}: {open:()=>void}) {
  return <button type="button" className="guide-link" aria-haspopup="dialog" onClick={open}>
    <CircleHelp size={17} aria-hidden/> Kısa rehber
  </button>;
}

export function ReadingTools({others,settings}:{others:()=>void; settings:()=>void}) {
  return <div className="story-tools">
    <button type="button" aria-haspopup="dialog" onClick={others}>Diğer yazılar <ChevronRight size={16} aria-hidden/></button>
    <button type="button" aria-haspopup="dialog" onClick={settings} aria-label="Okuma ayarları"><Settings2 size={18} aria-hidden/> Ayarlar</button>
  </div>;
}

export function ReaderGuide({mode,close,settings}: {mode:Mode;close:()=>void;settings:()=>void}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const d = ref.current!;
    const previous = document.body.style.overflow;
    const trigger = document.activeElement as HTMLElement | null;
    document.body.style.overflow = 'hidden';
    d.showModal();
    return () => {
      d.close();
      document.body.style.overflow = previous;
      if (trigger?.isConnected) trigger.focus({preventScroll:true});
    };
  }, []);
  const paged = mode === 'magazine';
  return <dialog ref={ref} className="reader-guide" aria-labelledby="guide-heading"
      onCancel={e=>{e.preventDefault();close()}}
      onClick={e=>{if(e.target===ref.current)close()}}>
    <div className="guide-inner">
      <header>
        <div>
          <span className="small-label">Kısa rehber</span>
          <h2 id="guide-heading">{paged?'Sayfa çevirerek oku':'Kaydırarak oku'}</h2>
        </div>
        <button className="icon" onClick={close} aria-label="Kapat"><X size={22}/></button>
      </header>
      {paged ? <>
        <p><ArrowLeft/><span><strong>Sola kaydır</strong>Bir sonraki sayfaya geç.</span></p>
        <p><ArrowRight/><span><strong>Sağa kaydır</strong>Önceki sayfaya dön.</span></p>
        <p><ArrowUp/><span><strong>Yukarı kaydır</strong>İçindekiler listesini aç.</span></p>
      </> : <>
        <p><ArrowUp/><span><strong>Yukarı kaydır</strong>Yazı kapağın hemen altında başlar.</span></p>
        <p><ArrowRight/><span><strong>Sağa kaydır</strong>İçindekiler soldan açılır. Bir başlık ara veya sola kaydırıp kapat.</span></p>
        <p><ArrowLeft/><span><strong>Sola kaydır</strong>Kapakta ilk yazıya geç. Okurken diğer yazıları sağdan aç.</span></p>
        <p><ChevronRight/><span><strong>Önceki · Sonraki</strong>Oklarla yazı değiştir. Liste için ortadaki sayıya dokun.</span></p>
      </>}
      <p><Settings2/><span><strong>Ayarlar</strong>Yazı boyutunu, temayı ve okuma biçimini değiştir. Bu rehberi yeniden açabilirsin.</span></p>
      <footer>
        <button onClick={settings}>Ayarları aç</button>
        <button className="cta" onClick={close}>Anladım <ArrowDown size={17}/></button>
      </footer>
    </div>
  </dialog>;
}
