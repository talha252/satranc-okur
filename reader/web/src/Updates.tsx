import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { RefreshCw, BookOpen, ArrowRight } from 'lucide-react';
import {archiveEnabled} from './portable';
import OfflineStorage from './OfflineStorage';
import { cached, rejected } from './cache';

type Check = { state: string; checkedAt: number };
type Status = {
  magazine: Check & {revision: string};
};
const blank: Status = {
  magazine: { state: 'bundled', checkedAt: 0, revision: '' },
};
const pending = (s: Status) => s.magazine.state !== 'checking' &&
  !!s.magazine.revision && s.magazine.revision !== cached.revision;
function useStatus(onCover: boolean) {
  const [status, setStatus] = useState(blank);
  useEffect(() => {
    let stopped = false, busy = false;
    let timer: number;
    async function check() {
      if (document.hidden || busy || stopped) return;
      busy = true;
      clearTimeout(timer);
      let wait = onCover ? 60000 : 3000;
      try {
        const state: Status = await fetch('/reader-status.json', { cache: 'no-store' }).then(r => r.json());
        if (stopped || !state?.magazine) return;
        setStatus(state);
        if (state.magazine.state === 'checking') wait = 1600;
        // Never replace a page under a reader or open dialog. A bad cache must not loop.
        if (onCover && pending(state) && scrollY === 0 && !location.hash && !location.search &&
            !document.querySelector('dialog[open],.folio[data-open="true"],.folio.turning') && !document.hidden &&
            sessionStorage.getItem('applied') !== state.magazine.revision) {
          sessionStorage.setItem('applied', state.magazine.revision);
          sessionStorage.setItem('svs1.keep-cover','1');
          location.reload();
        }
      } catch { /* Offline and browser previews can keep reading. */ }
      finally {
        busy = false;
        if (!stopped) timer = window.setTimeout(check, wait);
      }
    }
    check();
    window.addEventListener('reader-status', check);
    document.addEventListener('visibilitychange', check);
    return () => {
      stopped = true;
      clearTimeout(timer);
      window.removeEventListener('reader-status', check);
      document.removeEventListener('visibilitychange', check);
    };
  }, [onCover]);
  return status;
}
export function SyncIcon() {
  const state = useStatus(true);
  const dot = pending(state);
  return <Link to="/guncellemeler/" className={'icon sync-button' + (dot ? ' available' : '')}
    aria-label={dot ? 'Yeni sayı hazır' : 'Dergiyi yenile'}><RefreshCw size={18}/>
  </Link>;
}
function checked(time: number) {
  if (!time) return null;
  return <time>Son kontrol · {new Intl.DateTimeFormat('tr-TR', {
    day:'numeric', month:'short', hour:'2-digit', minute:'2-digit'
  }).format(time)}</time>;
}
export function Updates() {
  const state = useStatus(false);
  const {magazine} = state;
  const [asking, ask] = useState(false);
  const busy = asking || magazine.state === 'checking';
  return <div className="pad update-page">
    <h1>Dergiyi yenile</h1>
    <section>
      <h2><BookOpen size={22}/> Satranç vs.</h2>
      <p role="status">{pending(state) ? 'Yeni içerik hazır.' : rejected || magazine.state === 'error' ?
        'Yenileme başarısız. Cihazdaki kopyayı okuyabilirsin.' :
        magazine.state === 'checking' ? 'Yeni yazılar aranıyor…' : magazine.checkedAt ?
        'Dergi güncel.' : 'Cihazdaki sayı açık.'}</p>
      {checked(magazine.checkedAt)}
      {pending(state) && <button className="cta" onClick={() => {sessionStorage.setItem('svs1.keep-cover','1'); location.assign('/');}}>Kapağı aç <ArrowRight size={18}/></button>}
      <small>Yeni yazı ve sayılar otomatik gelir. Okuduğun sayfa değişmez.</small>
    </section>
    <div className="check-now">
      <a className="cta" href="satrancokur://sync" aria-disabled={busy} onClick={e => {
        if (busy) return e.preventDefault();
        ask(true);
        window.setTimeout(() => { ask(false); window.dispatchEvent(new Event('reader-status')); }, 1200);
      }}><RefreshCw size={18} className={busy ? 'rotating' : ''}/>{busy ? 'Denetleniyor…' : 'Dergiyi yenile'}</a>
      <small>Mobil veri kullanabilir.</small>
    </div>
    {archiveEnabled && <OfflineStorage/>}
  </div>;
}
