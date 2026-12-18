import { useLayoutEffect, useRef } from 'react';
import { useLocation, type Location } from 'react-router-dom';

export function read<T>(k: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem('svs1.' + k) ?? 'null') ?? fallback;
  } catch {
    return fallback;
  }
}
export function save(k: string, value: unknown) {
  try {
    localStorage.setItem('svs1.' + k, JSON.stringify(value));
  } catch {
    /* Private or full browser storage can leave a session memory-only. */
  }
}
type Spot = { y: number; ratio: number; index: number; part: number; leaf?: number; inline?: boolean };

// Resolve once during startup. Explicit destinations, history and catalogue refreshes win.
export function launchPosition(route: Location, launch: string, articles: ReadonlyMap<string, unknown>, cover: string) {
  if (launch !== 'resume' || route.pathname !== '/' || route.search || route.hash || history.state?.idx > 0)
    return null;
  const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
  if (nav?.type === 'back_forward') return null;
  try {
    if (sessionStorage.getItem('svs1.keep-cover')) return null;
  } catch { /* Storage can be disabled. */ }
  const path = read<string>('last', '');
  const spot = read<Spot | null>('position.' + path, null);
  if (!articles.has(path) || !spot || !Number.isFinite(spot.ratio) || spot.ratio < 0 || spot.ratio > 1)
    return null;
  if (spot.leaf === undefined ? !Number.isFinite(spot.y) || spot.y < 0 : !Number.isInteger(spot.leaf) || spot.leaf < 0)
    return null;
  return { path, inline: path === cover && spot.inline === true };
}

const pages = new Map<string, number>();
export function usePosition(remember: boolean, inlinePath?: string, paged=false, mode="", layoutId="", resumeInline=false) {
  const location = useLocation();
  const progress = useRef<HTMLDivElement>(null);
  const priorLayout = useRef(layoutId);
  useLayoutEffect(() => {
    const reflow = priorLayout.current !== layoutId;
    priorLayout.current = layoutId;
    if(paged){window.scrollTo(0,0);return;}
    const { pathname, hash, key } = location;
    const storyPath = inlinePath || pathname;
    const storageKey = 'position.' + storyPath;
    const saved=read<Spot | null>(storageKey, null);
    const oldY = pages.get(key) ?? 0;
    const follow = inlinePath && ((resumeInline && !pages.has(key)) ||
      (reflow && oldY >= innerHeight * 0.8) || (saved?.leaf !== undefined && read('follow-inline', false)));
    const spot = remember || follow ? saved : null;
    if(inlinePath)save('follow-inline',false);
    const blocks = () => document.querySelector('[data-cp]')?.children;
    let restoring = true;
    let lastY = -1;
    let updateTimer = 0;
    const capture = () => {
      const y = window.scrollY;
      const ratio = Math.min(
        1,
        Math.max(0, y / Math.max(1, document.documentElement.scrollHeight - innerHeight)),
      );
      if (progress.current) progress.current.style.transform = 'scaleX(' + ratio + ')';
      if (restoring || lastY === y) return;
      lastY = y;
      pages.set(key, y);
      if (!remember && (!inlinePath || y < innerHeight * 0.8)) return;
      let index = -1,
        part = 0;
      const list = blocks();
      if (list) {
        for (let i = 0; i < list.length; i++) {
          const r = list[i].getBoundingClientRect();
          if (r.bottom >= 68) {
            if (r.top <= 100) {
              index = i;
              part = (68 - r.top) / Math.max(r.height, 1);
            }
            break;
          }
        }
      }
      save(storageKey, { y, ratio, index, part, inline: !!inlinePath });
      if (y > 80 || remember) save('last', storyPath);
    };
    const schedule = () => {
      if (progress.current)
        progress.current.style.transform =
          'scaleX(' +
          Math.min(1, window.scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight)) +
          ')';
      clearTimeout(updateTimer);
      updateTimer = window.setTimeout(capture, 130);
    };
    const firstPage = !!inlinePath && spot?.leaf === 0;
    const restore = () => {
      if (!restoring) return;
      const elem = spot && blocks()?.[spot.index];
      const r = elem?.getBoundingClientRect();
      const start = firstPage ? document.getElementById('yazi')?.getBoundingClientRect() : null;
      const y = start ? window.scrollY + start.top :
        r ? window.scrollY + r.top + r.height * spot.part - 68 : (spot?.y ?? oldY);
      window.scrollTo(0, Math.max(0, y));
      capture();
    };
    const pending: number[] = [];
    function finish() {
      if (!restoring) return;
      pending.forEach(clearTimeout);
      restoring = false;
      capture();
    }
    window.scrollTo(0, 0);
    if (!hash && (firstPage || spot?.y || oldY)) {
      restore();
      [70, 250, 600, 1150].forEach((ms) => pending.push(window.setTimeout(restore, ms)));
      pending.push(window.setTimeout(finish, 1200));
    } else {
      restoring = false;
      if (progress.current) progress.current.style.transform = 'scaleX(0)';
      if (remember && !hash && !saved) capture();
    }
    const events = ['touchstart', 'pointerdown', 'wheel', 'keydown'];
    events.forEach((e) => window.addEventListener(e, finish, { passive: true }));
    window.addEventListener('scroll', schedule, { passive: true });
    document.addEventListener('visibilitychange', capture);
    window.addEventListener('pagehide', capture);
    // The outgoing page can already have been replaced by the time a layout
    // cleanup runs. Capture the old document before the router changes it.
    document.addEventListener('click', capture, true);
    window.addEventListener('popstate', capture, true);
    return () => {
      document.removeEventListener('click', capture, true);
      window.removeEventListener('popstate', capture, true);
      pending.forEach(clearTimeout);
      clearTimeout(updateTimer);
      events.forEach((e) => window.removeEventListener(e, finish));
      window.removeEventListener('scroll', schedule);
      document.removeEventListener('visibilitychange', capture);
      window.removeEventListener('pagehide', capture);
    };
    // resumeInline is a one-time startup instruction, never a reason to reset a scroll.
  }, [location.key, location.pathname, location.hash, remember, inlinePath,paged,mode,layoutId]);
  return progress;
}
