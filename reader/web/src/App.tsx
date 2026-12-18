import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Bookmark,
  BookOpen,
  ChevronRight,
  Check,
  Grid2X2,
  List,
  Minus,
  Moon,
  Plus,
  Search,
  Share2,
  Sun,
  X,
  Info,
  BookMarked,
} from 'lucide-react';
import Markdown from 'markdown-to-jsx';
import ArticleBody from './components/ArticleBody';
import PhotoCredit, { PHOTO } from './components/PhotoCredit';
import { articlePath, articleByOldSlug, catLabel, type Article } from './data/articles';
import {
  articles,
  byPath,
  chapters,
  cover,
  issue,
  matches,
  minutes,
  photo,
  searchArticles,
  searchGames,
  thumbnail,
  venue,
  type Match,
} from './catalog';
import { read, save, usePosition } from './reading';
import notices from './notices.txt?raw';

declare global {
  interface Window {
    svsBack?: () => boolean;
  }
}

function Knight({ size = 24 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M5 20.8h15M6 17.5c.1-3.5 4-4.7 5.2-7.1L6 12.1l-2-2.6 4.6-5L8 2l4.5 1.5c5.5 1.8 6.2 7.4 6.2 14H6Z" />
      <path d="M10.3 6.7h.1" />
    </svg>
  );
}
const tabs = [
  ['/', BookOpen, 'Dergi'],
  ['/ara/', Search, 'Ara'],
  ['/oyunlar/', Knight, 'Oyunlar'],
  ['/kayitli/', Bookmark, 'Kayıtlı'],
] as const;
const themes = [
  ['night', Moon, 'Gece'],
  ['paper', BookOpen, 'Kâğıt'],
  ['light', Sun, 'Gündüz'],
] as const;
const sizes = [17, 19, 21, 23, 26];
const detailTitle = (a: Article) => (a.id === 'kapak' ? 'Mar del Plata, 1982' : a.title);
function Diagram({ match }: { match: Match }) {
  const cells = useMemo(() => thumbnail(match), [match]);
  return (
    <span className="diagram" aria-hidden>
      {cells.map((code, i) => (
        <span key={i} className={(i + Math.floor(i / 8)) % 2 ? 'black' : ''}>
          {code && <img src={'/chesspublica/pieces/' + code + '.png'} alt="" />}
        </span>
      ))}
    </span>
  );
}
function Thumbnail({ a }: { a: Article }) {
  return a.id === 'mugla' ? (
    <Diagram match={matches.find((g) => g.article === a)!} />
  ) : (
    <img className={'thumb t-' + a.id} loading="lazy" src={photo(a)} alt="" />
  );
}
type Shelf = { saved: string[]; toggle: (p: string) => void };
function Mark({ path, shelf }: { path: string; shelf: Shelf }) {
  const selected = shelf.saved.includes(path);
  return (
    <button
      aria-label={selected ? 'Kaydı kaldır' : 'Kaydet'}
      aria-pressed={selected}
      className="icon mark"
      onClick={() => shelf.toggle(path)}
    >
      <Bookmark size={22} fill={selected ? 'currentColor' : 'none'} />
    </button>
  );
}
function Story({ a, shelf }: { a: Article; shelf: Shelf }) {
  return (
    <div className="story">
      <Link to={articlePath(a)} className="story-link">
        <div className="picture">
          <Thumbnail a={a} />
        </div>
        <div className="description">
          <div className="small-label">{a.listLabel || a.cat || a.author}</div>
          <h3>{detailTitle(a)}</h3>
          <span className="line-meta">
            {a.id === 'giris' ? (
              minutes(a)
            ) : (
              <>
                {a.author} <b>·</b> {minutes(a)}
              </>
            )}
          </span>
        </div>
      </Link>
      <Mark path={articlePath(a)} shelf={shelf} />
    </div>
  );
}
function GameRow({ m, shelf }: { m: Match; shelf: Shelf }) {
  return (
    <div className="game-row">
      <Link to={m.path}>
        <Diagram match={m} />
        <div className="description">
          <strong>
            <i className="pw" />
            {m.game.white}
          </strong>
          <strong>
            <i className="pb" />
            {m.game.black}
          </strong>
          <span className="line-meta">{venue(m.game)}</span>
        </div>
      </Link>
      <Mark path={m.path} shelf={shelf} />
    </div>
  );
}
function Resume() {
  const path = read('last', '');
  const a = articles.get(path);
  const percent = Math.round(read('position.' + path, { ratio: 0 }).ratio * 100);
  if (!a || percent >= 100) return null;
  return (
    <Link to={path} className="resume">
      <span
        className="dial"
        style={{ background: 'conic-gradient(var(--accent) ' + Math.max(2, percent) + '%, var(--line) 0)' }}
      >
        <span>
          <BookMarked size={18} />
        </span>
      </span>
      <span className="description">
        <span className="small-label">Kaldığın yer{percent > 0 ? ' · %' + percent : ''}</span>
        <strong>{detailTitle(a)}</strong>
      </span>
      <ChevronRight size={20} />
    </Link>
  );
}
function Cover({ shelf, settings }: { shelf: Shelf; settings: () => void }) {
  const [grid, setGrid] = useState(() => read('grid', false));
  const path = articlePath(cover);
  return (
    <>
      <section className="cover" aria-labelledby="headline">
        <Link to={path} className="cover-image" aria-label={cover.title}>
          <img src={PHOTO.src} alt={PHOTO.alt} />
        </Link>
        <div className="mast">
          <h1>
            Satranç <em>vs.</em>
          </h1>
          <button className="icon aa" onClick={settings} aria-label="Okuma ayarları">
            Aa
          </button>
        </div>
        <div className="issue-line">
          Sayı 01 <span /> Ekim – Aralık 2026
        </div>
        <div className="feature">
          <div className="eyebrow">
            <span />
            Kapak yazısı
          </div>
          <h2 id="headline">
            <Link to={path}>
              Mar del Plata, <em>1982</em>
            </Link>
          </h2>
          <p>Jan Timman ve bir zaferin anatomisi</p>
          <div className="byline">
            {cover.author}
            <b>·</b>
            {minutes(cover)}
          </div>
          <div className="actions">
            <Link to={path} className="cta">
              Oku <ArrowRight size={19} />
            </Link>
            <Mark path={path} shelf={shelf} />
          </div>
        </div>
      </section>
      <div className="pad">
        <Resume />
        <div className="section-head">
          <h2>Bu sayıda</h2>
          <button
            aria-label={grid ? 'Liste görünümü' : 'Izgara görünümü'}
            className="icon layout"
            onClick={() => {
              save('grid', !grid);
              setGrid(!grid);
            }}
          >
            {grid ? <List size={21} /> : <Grid2X2 size={19} />}
          </button>
        </div>
        <div className={grid ? 'mosaic' : 'stories'}>
          {issue.map((a) => (
            <Story key={a.id} a={a} shelf={shelf} />
          ))}
        </div>
        <Link to="/hakkinda/" className="about">
          <Info size={15} /> Satranç Okur · Künye
        </Link>
      </div>
    </>
  );
}
function Empty({ shelf = false }: { shelf?: boolean }) {
  return (
    <div className="empty">
      {shelf ? <Bookmark size={42} /> : <Search size={38} />}
      <h2>{shelf ? 'Henüz kayıt yok' : 'Sonuç bulunamadı'}</h2>
      <p>{shelf ? 'Yazı ve oyunları yer imiyle buraya kaydet.' : 'Başka bir ad veya sözcük dene.'}</p>
      {shelf && (
        <Link to="/" className="cta">
          Dergiye git <ArrowRight size={19} />
        </Link>
      )}
    </div>
  );
}

function Browse({
  page,
  shelf,
  settings,
  q,
  setQuery,
}: {
  page: string;
  shelf: Shelf;
  settings: () => void;
  q: string;
  setQuery: (text: string) => void;
}) {
  const saved = page === '/kayitli/';
  const games = page === '/oyunlar/';
  const [category, choose] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const results = useMemo(() => (q.trim() ? searchArticles(q) : []), [q]);
  const gamesFound = useMemo(() => searchGames(q), [q]);
  const filters = games
    ? ['Tümü', 'Timman', 'Aronian', 'Selbes', 'Smyslov', 'İnci', 'Palavan']
    : ['Tümü', 'Yazılar', 'Oyunlar'];
  const subset =
    games && category
      ? gamesFound.filter((g) => (g.game.white + ' ' + g.game.black).includes(category))
      : gamesFound;
  return (
    <div className="pad">
      <div className="page-head">
        <h1>{saved ? 'Kayıtlı' : games ? 'Oyunlar' : 'Ara'}</h1>
        {games && <span className="count">{matches.length}</span>}
        <button className="icon aa" onClick={settings} aria-label="Okuma ayarları">
          Aa
        </button>
      </div>
      {saved ? (
        <>
          <Resume />
          {!shelf.saved.length && <Empty shelf />}
          {shelf.saved.map((path) =>
            byPath.has(path) ? (
              <GameRow key={path} m={byPath.get(path)!} shelf={shelf} />
            ) : articles.has(path) ? (
              <Story key={path} a={articles.get(path)!} shelf={shelf} />
            ) : null,
          )}
        </>
      ) : (
        <>
          <label className="query">
            <Search size={21} />
            <input
              type="search"
              ref={input}
              aria-label="Ara"
              enterKeyHint="search"
              value={q}
              placeholder={games ? 'Oyuncu, turnuva, yıl' : 'Yazı, oyuncu veya açılış'}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur();
              }}
            />
            {q && (
              <button
                className="icon"
                aria-label="Temizle"
                onClick={() => {
                  setQuery('');
                  input.current?.focus();
                }}
              >
                <X size={18} />
              </button>
            )}
          </label>
          {!games && !q.trim() ? (
            <>
              <h2 className="subhead">Keşfet</h2>
              <div className="suggestions">
                {['Caro-Kann', 'Aronian', 'Timman', 'Karpov', 'Oyunsonları', 'Muğla'].map((t) => (
                  <button
                    key={t}
                    onClick={() => {
                      choose('');
                      setQuery(t);
                    }}
                  >
                    {t}
                  </button>
                ))}
              </div>
              <h2 className="subhead">Satranca ilk adım</h2>
              {chapters.map((a, i) => (
                <Link className="chapter" key={a.id} to={articlePath(a)}>
                  <span>{String(i + 1).padStart(2, '0')}</span>
                  {i === 0 ? 'Önsöz ve giriş' : a.title}
                  <ChevronRight size={17} />
                </Link>
              ))}
            </>
          ) : (
            <>
              <div className="filters">
                {filters.map((t, i) => (
                  <button
                    key={t}
                    aria-pressed={i === 0 ? !category : category === t}
                    onClick={() => choose(i ? t : '')}
                  >
                    {t}
                  </button>
                ))}
              </div>
              {!games && category !== 'Oyunlar' && results.length > 0 && (
                <>
                  <h2 className="subhead">
                    Yazılar <small>{results.length}</small>
                  </h2>
                  {results.map((a) => (
                    <Story key={a.id} a={a} shelf={shelf} />
                  ))}
                </>
              )}
              {(games || category !== 'Yazılar') && subset.length > 0 && (
                <>
                  {!games && (
                    <h2 className="subhead">
                      Oyunlar <small>{subset.length}</small>
                    </h2>
                  )}
                  {subset.map((m) => (
                    <GameRow key={m.path} m={m} shelf={shelf} />
                  ))}
                </>
              )}
              {(games || !results.length || category === 'Oyunlar') &&
                (!subset.length || category === 'Yazılar') && <Empty />}
            </>
          )}
        </>
      )}
    </div>
  );
}

function Reading({ a, m }: { a: Article; m?: Match }) {
  const g = m?.game;
  const next = a.unlisted ? null : [cover, ...issue][[cover, ...issue].indexOf(a) + 1];
  return (
    <article className={'reading ' + (m ? 'analysis-page' : '')}>
      {m ? (
        <header className="match-head">
          <div className="small-label">{venue(g)}</div>
          <h1>
            {g.white} <em>–</em> {g.black}
          </h1>
          <Link to={articlePath(a) + '#' + g.id}>
            <BookOpen size={15} /> {detailTitle(a)} <ChevronRight size={15} />
          </Link>
        </header>
      ) : (
        <header className="opening">
          <span className="small-label">{catLabel(a) || 'Yayın ekibinden'}</span>
          <h1>{a.title}</h1>
          <div className="writer">
            {a.author} <b>·</b> {minutes(a)}
            {a.translator && ' · Türkçesi ' + a.translator}
          </div>
          {(a.dek || a.excerpt) && (
            <p className="dek">
              <Markdown options={{ forceInline: true }}>{a.dek || a.excerpt}</Markdown>
            </p>
          )}
          {a.photo && (
            <figure>
              <img src={PHOTO.src} alt={PHOTO.alt} />
              <figcaption>
                <PhotoCredit />
              </figcaption>
            </figure>
          )}
        </header>
      )}
      <ArticleBody
        key={a.id + (g?.id ?? '')}
        slug={a.unlisted ? undefined : a.slug}
        chunks={a.chunks}
        analysis={g}
      />
      <div className="endnote">
        <span>
          {a.author} · {a.date}
        </span>
        {a.note?.split(/<br\s*\/?>/i).map((s, i) => (
          <p key={i}>
            <Markdown options={{ forceInline: true }}>{s}</Markdown>
          </p>
        ))}
        {a.credit && <a href={a.credit.href}>{a.credit.text}</a>}
        <button
          className="icon"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          aria-label="Başa dön"
        >
          <ArrowUp size={20} />
        </button>
      </div>
      {next && !m && (
        <Link className="next-story" to={articlePath(next)}>
          <span className="small-label">Sıradaki yazı</span>
          <strong>{detailTitle(next)}</strong>
          <ArrowRight size={22} />
        </Link>
      )}
    </article>
  );
}
function About() {
  return (
    <div className="pad about-page">
      <Knight size={40} />
      <h1>Satranç Okur</h1>
      <p>Satranç vs. dergisinin ilk sayısı için bağımsız, kişisel okuma uygulaması. Sürüm 0.1.0</p>
      <p>
        Yazılar ve oyunlar çevrimdışı çalışır. Kayıtların ve okuma konumun bu cihazda kalır. Dış bağlantılar
        başka bir uygulamada açılır.
      </p>
      <a href="https://satrancvs.com/">satrancvs.com ↗</a>
      <details>
        <summary>Eserler ve lisanslar</summary>
        <pre>{notices}</pre>
      </details>
    </div>
  );
}

export default function App() {
  const { pathname } = useLocation();
  const page = pathname.endsWith('/') ? pathname : pathname + '/';
  const navigate = useNavigate();
  const [saved, setSaved] = useState(() => read<string[]>('saved', []));
  const [theme, setTheme] = useState(() => read<string>('theme', 'night'));
  const [size, setSize] = useState(() => read<number>('size', 2));
  const [queries, setQueries] = useState<Record<string, string>>({});
  const [show, showSettings] = useState(false);
  const [message, say] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const timer = useRef<number>();
  const m = byPath.get(page);
  const a = m?.article ?? articles.get(page) ?? articleByOldSlug(page.slice(1, -1));
  const detail = !!a || page === '/hakkinda/';
  const progress = usePosition(!!a && !m);
  const shelf = {
    saved,
    toggle: (path: string) => {
      const exists = saved.includes(path);
      const updated = exists ? saved.filter((p) => p !== path) : [path, ...saved];
      setSaved(updated);
      save('saved', updated);
      say(exists ? 'Kayıt kaldırıldı' : 'Kaydedildi');
      clearTimeout(timer.current);
      timer.current = window.setTimeout(() => say(''), 1300);
    },
  };
  function back() {
    if (show) {
      showSettings(false);
      return true;
    }
    if (detail) {
      if (history.state?.idx > 0) navigate(-1);
      else navigate('/', { replace: true });
      return true;
    }
    if (page !== '/') {
      navigate('/', { replace: true });
      return true;
    }
    return false;
  }
  useEffect(() => {
    window.svsBack = back;
    return () => {
      delete window.svsBack;
    };
  });
  useLayoutEffect(() => {
    if (!show) return;
    const d = dialog.current!;
    d.showModal();
    document.body.style.overflow = 'hidden';
    return () => {
      d.close();
      document.body.style.overflow = '';
    };
  }, [show]);
  useEffect(() => {
    const intercept = (event: MouseEvent) => {
      const link = (event.target as Element).closest?.('a[href]') as HTMLAnchorElement;
      if (!link || event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey) return;
      const url = new URL(link.href, location.href);
      if (url.origin !== location.origin) {
        if (['http:', 'https:', 'mailto:'].includes(url.protocol) && link.target === '_blank') {
          event.preventDefault();
          window.location.assign(url.href);
        }
        return;
      }
      if (!url.pathname.endsWith('/') && /\.[a-z0-9]+$/i.test(url.pathname)) return;
      event.preventDefault();
      navigate(url.pathname + url.search + url.hash);
    };
    document.addEventListener('click', intercept);
    return () => document.removeEventListener('click', intercept);
  }, [navigate]);
  const settings = () => showSettings(true);
  const share =
    a &&
    (m ? m.game.white + ' – ' + m.game.black + '\n' : '') +
      a.title +
      '\nhttps://satrancvs.com' +
      articlePath(a) +
      (m ? '#' + m.game.id : '');
  return (
    <div
      className={'sk reader ' + (theme === 'night' ? '' : 'sk-light ') + theme}
      style={{ '--text': sizes[size] + 'px' } as CSSProperties}
    >
      <main className={detail ? 'detail' : 'tab-page'}>
        {detail ? (
          <>
            <div className="toolbar">
              <button className="icon" aria-label="Geri" onClick={back}>
                <ArrowLeft />
              </button>
              <span className="tool-label">
                {m ? 'Analiz' : a?.unlisted ? 'Kitap' : a ? 'Sayı 01' : 'Künye'}
              </span>
              {a && (
                <>
                  <a
                    className="icon"
                    aria-label="Yazıyı paylaş"
                    href={'satrancokur://share?text=' + encodeURIComponent(share)}
                  >
                    <Share2 size={20} />
                  </a>
                  <Mark path={page} shelf={shelf} />
                  <button className="icon aa" onClick={settings} aria-label="Okuma ayarları">
                    Aa
                  </button>
                </>
              )}
              <div ref={progress} className="progress" />
            </div>
            {a ? <Reading key={page} a={a} m={m} /> : <About />}
          </>
        ) : page === '/' ? (
          <Cover shelf={shelf} settings={settings} />
        ) : tabs.some(([p]) => p === page) ? (
          <Browse
            key={page}
            page={page}
            q={queries[page] ?? ''}
            setQuery={(q) => setQueries({ ...queries, [page]: q })}
            shelf={shelf}
            settings={settings}
          />
        ) : (
          <div className="empty">
            <h2>Sayfa bulunamadı</h2>
            <Link to="/">Dergiye dön</Link>
          </div>
        )}
      </main>
      {!detail && (
        <nav className="tabs" aria-label="Gezinti">
          {tabs.map(([p, Icon, label]) => (
            <Link
              key={p}
              to={p}
              replace
              aria-current={p === page ? 'page' : undefined}
              onClick={() => {
                if (page === p) window.scrollTo(0, 0);
              }}
            >
              <Icon size={24} />
              <span>{label}</span>
            </Link>
          ))}
        </nav>
      )}
      {message && (
        <div className="snack" role="status">
          <Check size={17} />
          {message}
        </div>
      )}
      {show && (
        <dialog
          className="settings"
          aria-label="Okuma ayarları"
          ref={dialog}
          onCancel={(e) => {
            e.preventDefault();
            showSettings(false);
          }}
          onClick={(e) => {
            if (e.target === dialog.current) showSettings(false);
          }}
        >
          <div className="sheet">
            <div className="section-head">
              <h2>Okuma</h2>
              <button className="icon" onClick={() => showSettings(false)} aria-label="Kapat">
                <X size={22} />
              </button>
            </div>
            <div className="size-control">
              <button
                className="icon"
                disabled={size <= 0}
                aria-label="Yazıyı küçült"
                onClick={() => {
                  save('size', size - 1);
                  setSize(size - 1);
                }}
              >
                <Minus />
              </button>
              <span>
                Satranç <em>vs.</em>
              </span>
              <button
                className="icon"
                disabled={size >= sizes.length - 1}
                aria-label="Yazıyı büyüt"
                onClick={() => {
                  save('size', size + 1);
                  setSize(size + 1);
                }}
              >
                <Plus />
              </button>
            </div>
            <div className="themes">
              {themes.map(([t, I, label]) => (
                <button
                  key={t}
                  className={t}
                  aria-pressed={theme === t}
                  onClick={() => {
                    save('theme', t);
                    setTheme(t);
                  }}
                >
                  <I size={20} />
                  {label}
                </button>
              ))}
            </div>
          </div>
        </dialog>
      )}
    </div>
  );
}
