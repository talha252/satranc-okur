import { portable, archiveEnabled, asset } from './portable';
import Palavan from './Palavan';
import Magazine,{ModeControls,turnPreferences,forgetVisit,type Mode} from './Magazine';
import QuickContents,{ArticleNav} from './QuickContents';
import StudyDock from './StudyDock';
import {GuideLink, ReaderGuide, ReadingTools, startReading, useReaderSwipes} from './ReaderNavigation';
import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Database,
  ArrowDown,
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
  Users,
  ArrowUpRight,
  Link2,
  PenLine,
  Languages,
  LibraryBig,
  Rows3,
  Settings2,
  ListStart,
  ChevronsUpDown,
} from 'lucide-react';
import Markdown from 'markdown-to-jsx';
import ArticleBody, {pagedChapter} from './components/ArticleBody';
import Archive, {ArchiveList, DatabaseBoard, useArticleGames} from './Archive';
import DatabaseSearch from './DatabaseSearch';
import {mentionsFor, queryForGame, archivePath} from './lib/game-archive';
import PhotoCredit, { PHOTO } from './components/PhotoCredit';
import { articlePath, articleByOldSlug, catLabel, issueOf, type Article } from './data/articles';
import {
  articles,
  byPath,
  gamesFor,
  inArticle,
  linkedScore,
  chapters,
  edition,
  editions,
  issueLabel,
  matches,
  minutes,
  photo,
  searchArticles,
  searchGames,
  thumbnail,
  venue,
  type Match,
} from './catalog';
import { read, save, usePosition, launchPosition } from './reading';
import PositionLink from './components/PositionLink';
import {
  authors,
  authorPath,
  authorName,
  initials,
  findAuthors,
  players,
  playerPath,
  playerAuthor,
  publishedUrl,
  sourcesFor,
  referencesPath,
  example,
  type Author,
  type Player,
} from './people';
import { SyncIcon, Updates } from './Updates';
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
  ['/yazarlar/', Users, 'Yazarlar'],
  ['/oyunlar/', Knight, 'Oyunlar'],
  ['/kayitli/', Bookmark, 'Kayıtlı'],
] as const;
const themes = [
  ['night', Moon, 'Gece'],
  ['paper', BookOpen, 'Kâğıt'],
  ['light', Sun, 'Gündüz'],
] as const;
const sizes = [17, 19, 21, 23, 26];
const detailTitle = (a: Article) => (a.id === 'kapak' && a.title.startsWith('Mar del Plata, 1982:') ? 'Mar del Plata, 1982' : a.title);
function Diagram({ match }: { match: Match }) {
  const cells = useMemo(() => thumbnail(match), [match]);
  return (
    <span className="diagram" aria-hidden>
      {cells.map((code, i) => (
        <span key={i} className={(i + Math.floor(i / 8)) % 2 ? 'black' : ''}>
          {code && <img src={asset('/chesspublica/pieces/' + code + '.png')} alt="" />}
        </span>
      ))}
    </span>
  );
}
function Thumbnail({ a }: { a: Article }) {
  return a.id === 'mugla' && matches.some(m => m.article === a) ? (
    <Diagram match={matches.find((g) => g.article === a)!} />
  ) : photo(a) ? (
    <img className={'thumb t-' + a.id} loading="lazy" src={asset(photo(a))} alt="" onError={e => e.currentTarget.hidden = true} />
  ) : <div className="no-photo"><Knight size={30}/></div>;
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
function Byline({ name }: { name: string }) {
  return (
    <Link className="bylink" aria-label={name + ' · Eserleri'} to={authorPath(name)}>
      {name}
      <ChevronRight size={13} />
    </Link>
  );
}

function Story({ a, shelf }: { a: Article; shelf: Shelf }) {
  const here = useLocation().pathname === authorPath(a.author);
  const count = gamesFor(a).length;
  return (
    <div className="story">
      <div className="story-link">
        <div className="picture">
          <Thumbnail a={a} />
        </div>
        <div className="description">
          <div className="small-label">{a.listLabel || a.cat || a.author}</div>
          <h3>
            <Link className="story-hit" to={articlePath(a)}>
              {detailTitle(a)}
            </Link>
          </h3>
          <span className="line-meta">
            {here ? (
              count > 0 ? (
                <Link className="bylink" to={referencesPath(a)}>
                  <Knight size={14} />
                  {count} oyun <ChevronRight size={13} />
                </Link>
              ) : null
            ) : (
              <Byline name={a.author} />
            )}{' '}
            <span className="duration">{minutes(a)}</span>
          </span>
        </div>
      </div>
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
          {example(m) ? (
            <>
              <strong>{m.game.event}</strong>
              <span className="line-meta">{m.article.title}</span>
            </>
          ) : (
            <>
              <strong>
                <i className="pw" />
                {m.game.white}
              </strong>
              <strong>
                <i className="pb" />
                {m.game.black}
              </strong>
              <span className="line-meta">{venue(m.game)}</span>
            </>
          )}
        </div>
      </Link>
      <Mark path={m.path} shelf={shelf} />
    </div>
  );
}
function Resume({compact=false}: {compact?:boolean}) {
  const path = read('last', '');
  const a = articles.get(path);
  const percent = Math.round(read('position.' + path, { ratio: 0 }).ratio * 100);
  if (!a || percent >= 100) return null;
  if (compact) return <Link to={path} className="resume compact" aria-label={'Kaldığın yer · ' + detailTitle(a)}>
    <BookMarked size={16}/>Devam{percent ? ' · %' + percent : ''}<ChevronRight size={14}/>
  </Link>;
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
function Cover({ shelf, settings, number,mode,layoutId,resumeInline,openContents,animation,guide,others }: {
  guide:()=>void; others:()=>void;
  mode:Mode;layoutId:string;resumeInline:boolean;shelf:Shelf;settings:()=>void;number:number;openContents:()=>void;animation:boolean
}) {
  const { id, cover, issue } = edition(number);
  const hint = !read('guide-seen',false);
  const path = articlePath(cover);
  const count = gamesFor(cover).length;
  const historical = detailTitle(cover) !== cover.title;
  const date = cover.date?.replace('Ekim–Kasım–Aralık', 'Ekim – Aralık');
  const contents = '/sayilar/?sayi=' + id;
  useEffect(() => {
    if(mode==='magazine')return;
    const nav = document.querySelector('.tabs');
    let last = scrollY;
    function update() {
      nav?.classList.toggle('at-cover', scrollY < 12);
      if (scrollY < 12 || Math.abs(scrollY - last) > 5) {
        nav?.classList.toggle('quiet', scrollY > last && scrollY > 80);
        last = scrollY;
      }
    }
    update();
    window.addEventListener('scroll', update, {passive:true});
    return () => {
      nav?.classList.remove('at-cover','quiet');
      window.removeEventListener('scroll', update);
    };
  }, [id,mode]);
  const front=(
      <section className="cover" aria-labelledby="headline">
        <Link to={path} className="cover-image" aria-label={cover.title}>
          <div className="cover-art"><Knight size={160}/></div>
          {photo(cover) && <img src={asset(photo(cover))} alt={historical ? PHOTO.alt : cover.thumbAlt || ''}
            onError={e => e.currentTarget.hidden = true}/>}
        </Link>
        <div className="mast">
          <h1>Satranç <em>vs.</em></h1>
          <div className="mast-tools">
            {!portable && <SyncIcon />}
            <button className="icon aa" onClick={settings} aria-label="Okuma ayarları" aria-haspopup="dialog">
              <Settings2 size={18} aria-hidden/> Ayarlar
            </button>
          </div>
        </div>
        <div className="cover-meta">
          <Link className="issue-line" to={contents}>
            {issueLabel(id)} {date && <><span /> {date}</>} <ChevronRight size={13}/>
          </Link>
          {hint && <GuideLink open={guide}/>}
        </div>
        <Resume compact />
        <div className="feature">
          <div className="eyebrow"><span />Kapak yazısı</div>
          <h2 id="headline" className={cover.title.length > 70 ? 'long-title' : ''}>
            <Link to={path}>{historical ? <>Mar del Plata, <em>1982</em></> : cover.title}</Link>
          </h2>
          {historical && <p>{cover.title.split(': ').slice(1).join(': ')}</p>}
          <div className="byline"><Byline name={cover.author} /><b>·</b>{minutes(cover)}</div>
          <div className="actions">
            <button className="cta" onClick={startReading}>Oku {mode==='magazine'?<ArrowRight size={19}/>:<ArrowDown size={19} />}</button>
            <Mark path={path} shelf={shelf} />
            {!!count && <Link to={referencesPath(cover)} className="cover-games" aria-label="Kapak yazısındaki oyunlar">
              <Knight size={19} />{count}
            </Link>}
            <Link className="icon contents-icon" to={contents} aria-label="Sayılar ve içindekiler"><Rows3 size={21}/></Link>
          </div>
        </div>
      </section>);
  if(mode==='magazine')return <Magazine key={path} a={cover} layoutId={layoutId} resumeInline={resumeInline} settings={settings}
    contents={openContents} animation={animation}
    title={detailTitle(cover)} cover={front} mark={<Mark path={path} shelf={shelf}/>}>
    <Reading a={cover} print inline/>
  </Magazine>;
  return (<>{front}
      {mode==='study' && <StudyDock key={'dock-'+path} a={cover}/>}
      <Reading key={path} a={cover} inline tools={mode==='scroll' && <ReadingTools others={others} settings={settings}/>} />
      <IssueList entries={issue} shelf={shelf} id={id} />
    </>
  );
}
function IssueList({entries, shelf, id}: {entries: Article[]; shelf: Shelf; id: number}) {
  const [grid, setGrid] = useState(() => read('grid', false));
  return <div className="pad contents-list">
    {entries.includes(edition(id).cover) && <Resume />}
    <div className="section-head">
      <h2>{issueLabel(id)}</h2>
      <button aria-label={grid ? 'Liste görünümü' : 'Izgara görünümü'} className="icon layout" onClick={() => {
        save('grid', !grid);
        setGrid(!grid);
      }}>{grid ? <List size={21} /> : <Grid2X2 size={19} />}</button>
    </div>
    <div className={grid ? 'mosaic' : 'stories'}>
      {entries.map(a => <Story key={a.id} a={a} shelf={shelf} />)}
    </div>
    <Link to="/hakkinda/" className="about"><Info size={15} /> Satranç Okur · Künye</Link>
  </div>;
}
function Contents({shelf, number}: {shelf: Shelf; number: number}) {
  const {id, cover, issue} = edition(number);
  return <>
    <div className="pad issue-chooser">
      {editions.length > 1 && <div className="editions">
        {editions.map(n => <Link key={n} replace to={'/sayilar/?sayi=' + n}
          aria-current={id===n ? 'page' : undefined}>{issueLabel(n)}</Link>)}
      </div>}
      <Link to={'/?sayi=' + id} className="back-cover"><BookOpen size={20}/> Kapağı aç <ArrowRight size={17}/></Link>
    </div>
    <IssueList entries={[cover, ...issue]} shelf={shelf} id={id}/>
  </>;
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

function AuthorsList({ items }: { items: Author[] }) {
  return (
    <div className="people">
      {items.map((a) => (
        <Link className="person-row" key={a.path} to={a.path}>
          <span className="monogram">
            {a.name === 'Yayın ekibi' ? <Users size={22} /> : initials(a.name)}
          </span>
          <div>
            <h3>{a.name}</h3>
            <div className="counts">
              {!!a.stories.length && (
                <span>
                  <PenLine />
                  {a.stories.length} yazı
                </span>
              )}
              {!!a.sections.length && (
                <span>
                  <LibraryBig />
                  {a.sections.length} bölüm
                </span>
              )}
              {!!a.translated.length && (
                <span>
                  <Languages />
                  {a.translated.length} çeviri
                </span>
              )}
              {!!a.games.length && (
                <span>
                  <Knight />
                  {a.games.length} oyun
                </span>
              )}
            </div>
          </div>
          <ChevronRight size={19} />
        </Link>
      ))}
    </div>
  );
}

function Directory({ settings }: { settings: () => void }) {
  return (
    <div className="pad">
      <div className="page-head">
        <h1>Yazarlar</h1>
        <span className="count">{authors.length}</span>
        <button className="icon aa" onClick={settings} aria-label="Okuma ayarları">
          Aa
        </button>
      </div>
      <AuthorsList items={authors} />
    </div>
  );
}

function Choices({ items }: { items: [string, string, number][] }) {
  const { pathname, search } = useLocation();
  const selected = new URLSearchParams(search).get('liste') || items[0]?.[0];
  return (
    <div className="filters choices">
      {items
        .filter((t) => t[2])
        .map(([id, label, count]) => (
          <Link
            key={id}
            to={pathname + '?liste=' + id}
            replace
            aria-current={id === selected ? 'page' : undefined}
          >
            {label}
            <small>{count}</small>
          </Link>
        ))}
    </div>
  );
}
function ChapterList({ items }: { items: Article[] }) {
  return (
    <>
      {items.map((a, i) => (
        <Link className="chapter" key={a.id} to={articlePath(a)}>
          <span>{String(i + 1).padStart(2, '0')}</span>
          {a.id === 'ia-giris' ? 'Önsöz ve giriş' : a.title}
          <ChevronRight size={17} />
        </Link>
      ))}
    </>
  );
}
function Profile({ author, player, shelf }: { author?: Author; player?: Player; shelf: Shelf }) {
  const person = author || player;
  const list = new URLSearchParams(useLocation().search).get('liste');
  const writing = author?.stories || player?.articles || [];
  const chapters = author?.sections || [];
  const articles = writing.filter((a) => !a.unlisted);
  const book = player ? writing.filter((a) => a.unlisted) : chapters;
  const games = person.games;
  const other = author ? playerPath(authorName(author.name)) : playerAuthor(player.name)?.path;
  const view =
    author?.translated.length && list === 'ceviriler'
      ? 'ceviriler'
      : player
        ? list === 'yazilar'
          ? 'yazilar'
          : 'oyunlar'
        : list === 'oyunlar' && games.length
          ? 'oyunlar'
          : list === 'bolumler' && book.length
            ? 'bolumler'
            : 'yazilar';
  const writingCount = writing.length;
  const tabs: [string, string, number][] = [
    ['yazilar', author ? 'Yazılar' : 'Kaynaklar', writingCount],
    ['ceviriler', 'Çeviriler', author?.translated.length || 0],
    ['bolumler', 'Bölümler', author ? book.length : 0],
    ['oyunlar', 'Oyunlar', games.length],
  ];
  return (
    <div className="pad profile">
      <section className="identity">
        <span className="monogram">
          {author ? (
            author.name === 'Yayın ekibi' ? (
              <Users size={37} />
            ) : (
              initials(author.name)
            )
          ) : (
            <Knight size={37} />
          )}
        </span>
        <h1>{person.name}</h1>
        {other && (
          <Link className="other-role" to={other}>
            {author ? <Knight size={15} /> : <PenLine size={15} />}
            {author ? 'Oyuncu profili' : 'Yazar profili'} <ChevronRight size={14} />
          </Link>
        )}
      </section>
      <Choices items={player ? tabs.reverse() : tabs} />
      {view === 'yazilar' && (
        <>
          {articles.map((a) => (
            <Story key={a.id} a={a} shelf={shelf} />
          ))}
          {player && book.map((a) => <Story key={a.id} a={a} shelf={shelf} />)}
        </>
      )}
      {view === 'ceviriler' && author.translated.map((a) => <Story key={a.id} a={a} shelf={shelf} />)}
      {view === 'bolumler' && <ChapterList items={book} />}
      {view === 'oyunlar' && games.map((m) => <GameRow key={m.path} m={m} shelf={shelf} />)}
    </div>
  );
}

function References({ a, shelf }: { a: Article; shelf: Shelf }) {
  const list = new URLSearchParams(useLocation().search).get('liste');
  const games = gamesFor(a);
  const links = sourcesFor(a);
  const count = archiveEnabled ? mentionsFor(a).length : 0;
  const external = !games.length || list === 'kaynaklar';
  return (
    <div className="pad references">
      <div className="issue-ref">
        <Link to={articlePath(a)}>
          <BookOpen size={19} />
          <h1>{detailTitle(a)}</h1>
          <ChevronRight size={18} />
        </Link>
        <Byline name={a.author} />
      </div>
      <Choices
        items={
          games.length
            ? [
                ['oyunlar', 'Oyunlar', games.length],
                ['kaynaklar', 'Kaynaklar', links.length],
                ['arsiv', 'Arşiv', count],
              ]
            : [['kaynaklar', 'Kaynaklar', links.length],['arsiv','Arşiv', count]]
        }
      />
      {archiveEnabled && list === 'arsiv' ? <ArchiveList a={a}/> : external ? (
        links.map(([title, url], i) => (
          <a key={url} href={url} className="source-row">
            <span className="source-glyph">
              {i === 0 ? (
                <BookOpen size={21} />
              ) : url.includes('chessgames.com') ? (
                <Knight size={21} />
              ) : (
                <Link2 size={19} />
              )}
            </span>
            <span>
              <strong>{title}</strong>
              <small>{new URL(url).hostname.replace(/^www\./, '')}</small>
            </span>
            <ArrowUpRight size={19} />
          </a>
        ))
      ) : (
        <>
          {games.map((m) => (
            <GameRow key={m.path} m={m} shelf={shelf} />
          ))}
          {a === linkedScore.article && byPath.has(linkedScore.path) && (
            <section className="related-score">
              <h2 className="subhead">Yazıda anılan oyun</h2>
              <GameRow m={linkedScore} shelf={shelf} />
            </section>
          )}
        </>
      )}
    </div>
  );
}

function ArticleLinks({ a }: { a: Article }) {
  const games = gamesFor(a);
  const path = referencesPath(a);
  return (
    <div className="article-actions">
      {!!games.length && (
        <Link to={path}>
          <Knight size={17} />
          {games.length} oyun
        </Link>
      )}
      <Link to={path + '?liste=kaynaklar'}>
        <Link2 size={17} />
        Kaynaklar
      </Link>
      {archiveEnabled && !!mentionsFor(a).length && <Link to={path + '?liste=arsiv'}><Database size={16}/>Arşiv</Link>}
      {a.unlisted && (
        <Link to="/satranca-ilk-adim/" aria-label="İçindekiler">
          <Rows3 size={17} />
          Kitap
        </Link>
      )}
    </div>
  );
}
function PlayerLink({ name }: { name: string }) {
  const path = playerPath(name);
  return path ? (
    <Link className="match-player" to={path}>
      {name}
    </Link>
  ) : (
    <>{name}</>
  );
}
function GameHeader({ m }: { m: Match }) {
  const { article: a, game: g } = m;
  const query = archiveEnabled && !m.reference && queryForGame(a.chunks,g);
  return (
    <header className="match-head">
      <div className="small-label">
        {m.reference ? 'Simultane · ' : ''}
        {venue(g) || a.title}
      </div>
      <h1>
        {example(m) ? (
          a.title
        ) : (
          <>
            <PlayerLink name={g.white} /> <em>–</em> <PlayerLink name={g.black} />
          </>
        )}
      </h1>
      <div className="game-actions">
        <Link to={inArticle(m)} aria-label={'Metinde gör · ' + a.title}>
          <BookOpen size={15} />
          {a.unlisted ? 'Bölüm' : 'Yazı'}
        </Link>
        <a
          href={publishedUrl(a, m)}
          aria-label={m.reference ? 'Kaynağı Chessgames’te aç' : 'Kaynağı satrancvs.com’da aç'}
        >
          Kaynak
          <ArrowUpRight size={15} />
        </a>
        <PositionLink />
        {query && <Link className="match-archive" aria-label="Arşivde bul" title="Arşivde bul" to={archivePath(a,query)}><Database size={16}/></Link>}
      </div>
    </header>
  );
}
function RelatedGames({ m }: { m: Match }) {
  const group = m.reference ? [] : gamesFor(m.article);
  const index = group.indexOf(m);
  return (
    <div className="game-footer">
      <Link className="source-back" to={inArticle(m)}>
        <BookOpen size={17} />
        {detailTitle(m.article)}
        <ChevronRight size={17} />
      </Link>
      {group.length > 1 && (
        <div className="game-stepper">
          {index > 0 ? (
            <Link aria-label="Önceki oyun" to={group[index - 1].path} replace>
              <ArrowLeft size={20} />
            </Link>
          ) : (
            <span />
          )}
          <Link to={referencesPath(m.article)}>
            <Rows3 size={17} /> {index + 1} / {group.length}
          </Link>
          {index + 1 < group.length ? (
            <Link aria-label="Sonraki oyun" to={group[index + 1].path} replace>
              <ArrowRight size={20} />
            </Link>
          ) : (
            <span />
          )}
        </div>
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
  const { search, pathname } = useLocation();
  const navigate = useNavigate();
  const category = new URLSearchParams(search).get('filtre') || '';
  const choose = (v: string) =>
    navigate(pathname + (v ? '?filtre=' + encodeURIComponent(v) : ''), { replace: true });
  const writers = games ? [] : findAuthors(q);
  const input = useRef<HTMLInputElement>(null);
  const results = useMemo(() => (q.trim() ? searchArticles(q) : []), [q]);
  const gamesFound = useMemo(() => searchGames(q), [q]);
  const filters = games
    ? ['Tümü', 'Timman', 'Aronian', 'Kitap', 'Selbes', 'Smyslov', 'İnci', 'Palavan']
    : ['Tümü', 'Yazılar', 'Oyunlar', 'Yazarlar'];
  const subset =
    games && category
      ? gamesFound.filter((g) =>
          category === 'Kitap' ? g.article.unlisted : (g.game.white + ' ' + g.game.black).includes(category),
        )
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
              placeholder={games ? 'Oyuncu, turnuva, yıl' : 'Yazı, yazar, oyuncu veya açılış'}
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
                  choose('');
                  input.current?.focus();
                }}
              >
                <X size={18} />
              </button>
            )}
          </label>
          {archiveEnabled && <Link className="database-entry" to="/veritabani/">
            <Database size={18}/>Oyun arşivi<ChevronRight size={17}/>
          </Link>}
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
              <ChapterList items={chapters} />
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
              {(!category || category === 'Yazarlar') && writers.length > 0 && (
                <>
                  <h2 className="subhead">
                    Yazarlar <small>{writers.length}</small>
                  </h2>
                  <AuthorsList items={writers} />
                </>
              )}
              {!games && (!category || category === 'Yazılar') && results.length > 0 && (
                <>
                  <h2 className="subhead">
                    Yazılar <small>{results.length}</small>
                  </h2>
                  {results.map((a) => (
                    <Story key={a.id} a={a} shelf={shelf} />
                  ))}
                </>
              )}
              {(games || !category || category === 'Oyunlar') && subset.length > 0 && (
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
              {!(games || category === 'Oyunlar'
                ? subset.length
                : category === 'Yazılar'
                  ? results.length
                  : category === 'Yazarlar'
                    ? writers.length
                    : results.length + writers.length + subset.length) && <Empty />}
            </>
          )}
        </>
      )}
    </div>
  );
}

function Reading({ a, m, inline = false, print=false, tools }: { tools?:React.ReactNode; print?:boolean; a: Article; m?: Match; inline?: boolean }) {
  const {cover, issue} = edition(issueOf(a));
  const g = m?.game;
  const chapter=useMemo(()=>print?pagedChapter(a.chunks):null,[print,a.chunks]);
  const Ending=print?'footer':Fragment;
  const next = a.unlisted ? null : [cover, ...issue][[cover, ...issue].indexOf(a) + 1];
  return (
    <article id={inline ? 'yazi' : undefined} className={'reading ' + (m ? 'analysis-page' : inline ? 'cover-reading' : '')}>
      {m ? (
        <GameHeader m={m} />
      ) : inline ? null : (
        <header className="opening">
          <span className="small-label">{catLabel(a) || 'Yayın ekibinden'}</span>
          <h1>{a.title}</h1>
          <div className="writer">
            <Byline name={a.author} /> <b>·</b> {minutes(a)}
            {a.translator && (
              <span className="translated">
                Türkçesi <Byline name={a.translator} />
              </span>
            )}
          </div>
          <ArticleLinks a={a} />
          {(a.dek || a.excerpt) && (
            <p className="dek">
              <Markdown options={{ forceInline: true }}>{a.dek || a.excerpt}</Markdown>
            </p>
          )}
          {a.photo && photo(a) === PHOTO.src && (
            <figure>
              <img src={asset(PHOTO.src)} alt={PHOTO.alt} />
              <figcaption>
                <PhotoCredit />
              </figcaption>
            </figure>
          )}
        </header>
      )}
      {tools}
      {!inline && !print && !m && a.id==='palavan' && <Palavan/>}
      <ArticleBody
        key={a.id + (g?.id ?? '')}
        slug={a.slug}
        chunks={m?.reference?.chunks ?? chapter?.body ?? a.chunks}
        analysis={g}
        print={print}
      />
      {m && <RelatedGames m={m} />}
      <Ending>
        {chapter?.navigation}
        {inline && <><ArticleLinks a={a} />{photo(a) === PHOTO.src && <PhotoCredit className="cover-credit" />}</>}
        <div className="endnote">
          {m?.reference ? (
            <a href={m.reference.score}>Oyun kaydı · Academia Rafael Leitão ↗</a>
          ) : (
            <span>
              <Byline name={a.author} /> · {a.date}
            </span>
          )}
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
      </Ending>
    </article>
  );
}
function About() {
  return (
    <div className="pad about-page">
      <Knight size={40} />
      <h1>Satranç Okur</h1>
      <p>Satranç vs. dergisi için bağımsız okuma uygulaması. Sürüm 0.9.1</p>
      {portable ? <p>Dergi ve oyunlar çevrimdışı açılır. Tarayıcın izin verirse kayıtların ve okuma konumun bu cihazda saklanır. Dış bağlantılar için internet gerekir.</p> : <><p>
        Yazılar ve oyunlar çevrimdışı çalışır. Kayıtların ve okuma konumun bu cihazda kalır. Dış bağlantılar
        başka bir uygulamada açılır.
      </p>
      <p>Yeni sayılar için satrancvs.com ve GitHub denetlenir.</p>
      <p><Link to="/guncellemeler/">Dergiyi yenile →</Link></p></>}
      <a href="https://satrancvs.com/">satrancvs.com ↗</a>
      <details>
        <summary>Eserler ve lisanslar</summary>
        <pre>{notices}</pre>
      </details>
    </div>
  );
}

const spacings = [['compact', 'Sıkı'], ['normal', 'Normal'], ['relaxed', 'Ferah']] as const;
const launches = [['cover', 'Kapak', BookOpen], ['resume', 'Kaldığım yer', BookMarked]] as const;

export default function App() {
  const route = useLocation();
  const { pathname, search,key:currentKey } = route;
  const [mode,setMode]=useState(()=>read<Mode>('mode','scroll'));
  const [feedback,setFeedback]=useState(turnPreferences);
  const [autoGames,setAutoGames]=useState(()=>archiveEnabled && read('autoGames',true));
  const [quick,setQuick]=useState<'contents'|'others'|'pull'|null>(null);
  const openContents=useCallback(()=>setQuick('contents'),[]);
  const pullContents=useCallback(()=>setQuick('pull'),[]);
  const openOthers=useCallback(()=>setQuick('others'),[]);
  const [guide,setGuide]=useState(false);
  const number = Number(new URLSearchParams(search).get("sayi"));
  const page = pathname.endsWith('/') ? pathname : pathname + '/';
  const navigate = useNavigate();
  const [saved, setSaved] = useState(() => read<string[]>('saved', []));
  const [theme, setTheme] = useState(() => read<string>('theme', 'night'));
  const [size, setSize] = useState(() => read<number>('size', 2));
  const [spacing, setSpacing] = useState(() => {
    const pref = read<string>('spacing', 'normal');
    return spacings.find(([id]) => id === pref)?.[0] ?? 'normal';
  });
  const [launch, setLaunch] = useState(() => read<string>('launch', 'cover') === 'resume' ? 'resume' : 'cover');
  // Preserve the original pagination key for readers upgrading with normal spacing.
  const layoutId = spacing === 'normal' ? String(size) : size + '-' + spacing;
  const [opening, setOpening] = useState(() => launchPosition(route, launch, articles, articlePath(edition(number).cover)));
  const resumeInline = !!opening?.inline;
  useEffect(() => {
    try { sessionStorage.removeItem('svs1.keep-cover'); } catch { /* Storage can be disabled. */ }
  }, []);
  // BrowserRouter attaches its history listener in a layout effect.
  useEffect(() => {
    if (!opening) return;
    setOpening(null);
    if (!opening.inline) navigate(opening.path, { replace: true });
  }, [navigate, opening]);
  const [queries, setQueries] = useState<Record<string, string>>({});
  const [show, showSettings] = useState(false);
  const [message, say] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const timer = useRef<number>();
  const m = byPath.get(page);
  const a = m?.article ?? articles.get(page) ?? articleByOldSlug(page.slice(1, -1));
  const author = authors.find((a) => a.path === page);
  const player = players.find((p) => p.path === page);
  const directory = page.startsWith('/dizin/') ? articles.get(page.slice('/dizin'.length)) : undefined;
  const archive = archiveEnabled && page.startsWith('/arsiv/') ? articles.get(page.slice('/arsiv'.length)) : undefined;
  const databaseId=page.match(/^\/veritabani\/([1-9]\d{0,9})\/$/)?.[1];
  const database=archiveEnabled && (!!databaseId || page==='/veritabani/');
  const updates = !portable && page === '/guncellemeler/';
  const contents = page === '/sayilar/';
  const detail = !!a || !!author || !!player || !!directory || !!archive || database || updates || contents || page === '/hakkinda/';
  const paged=mode==='magazine' && (page==='/'|| (!!a && !m));
  const currentStory=page==='/'?edition(number).cover:!m?a:undefined;
  const redirecting = opening && !opening.inline;
  useReaderSwipes(!!currentStory && !paged && !redirecting && !quick && !guide && !show,
    page==='/',currentKey,openContents,openOthers);
  useArticleGames(redirecting || !archiveEnabled ? undefined : currentStory,autoGames,page==='/',paged);
  const progress = usePosition(!!a && !m, page === '/' ? articlePath(edition(number).cover) : undefined,
    paged, mode, layoutId, resumeInline);
  function chooseMode(value:Mode){
    if(value===mode)return;
    if(page==='/'&&paged && document.querySelector('.folio[data-open="true"]'))save('follow-inline',true);
    if(value==='magazine'){
      forgetVisit(currentKey);
      if(page==='/' && scrollY>=innerHeight*.7)save('return-leaf',true);
    }
    setMode(value);save('mode',value);
  }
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
    const puzzle = document.querySelector<HTMLDialogElement>('dialog.pal-dialog[open]');
    if (puzzle) {
      puzzle.dispatchEvent(new Event('cancel'));
      return true;
    }
    if (guide) {
      setGuide(false);
      return true;
    }
    if (quick) {
      setQuick(null);
      return true;
    }
    if (show) {
      showSettings(false);
      return true;
    }
    if (detail) {
      if (history.state?.idx > 0) navigate(-1);
      else navigate('/', { replace: true });
      return true;
    }
    if (page === '/' && window.svsCover?.())return true;
    if (page === '/' && scrollY > 80) {
      window.scrollTo(0, 0);
      return true;
    }
    if (page !== '/' || search) {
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
      if (!link.href || link.hasAttribute('download')) return;
      if (portable) {
        // Markdown, print scores and the board use root-relative links.
        // React Router owns #/ routes. Handle legacy section anchors separately.
        const raw = link.getAttribute('href') || '';
        if (/^\/(?!\/)/.test(raw)) {
          event.preventDefault();
          navigate(raw);
        } else if (raw.startsWith('#') && !raw.startsWith('#/')) {
          event.preventDefault();
          navigate({hash:raw, search:route.search});
        } else if (/^https?:/.test(raw)) {
          link.target='_blank';
          link.rel='noopener noreferrer';
        }
        return;
      }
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
  }, [navigate,route.search]);
  const settings = () => {setGuide(false); showSettings(true)};
  const showGuide = () => {save('guide-seen',true); showSettings(false); setGuide(true)};
  const share =
    a && (m ? m.game.white + ' – ' + m.game.black + '\n' : '') + a.title + '\n' + publishedUrl(a, m);
  if (redirecting) return null;
  return (
    <div
      data-mode={mode}
      data-spacing={spacing}
      data-curl={feedback.animation}
      className={'sk reader ' + (theme === 'night' ? '' : 'sk-light ') + theme}
      style={{ '--text': sizes[size] + 'px' } as CSSProperties}
    >
      <main className={detail ? 'detail' : page === '/' ? 'tab-page issue-page' : 'tab-page'}>
        {detail ? (
          <>
            <div className="toolbar">
              <button className="icon" aria-label="Geri" onClick={back}>
                <ArrowLeft />
              </button>
              {a && !m && !paged ? (
                <button className="tool-label story-switch" onClick={openOthers} aria-haspopup="dialog" aria-label="Diğer yazılar">
                  Yazılar <ChevronRight size={15} aria-hidden/>
                </button>
              ) : <span className="tool-label">
                {archive || database ? 'Oyun arşivi' : m
                  ? 'Analiz'
                  : author
                    ? 'Yazarlar'
                    : player
                      ? 'Oyuncu'
                      : directory
                        ? 'Dizin'
                        : a?.unlisted
                          ? 'Kitap'
                          : a
                            ? issueLabel(issueOf(a))
                            : contents ? 'İçindekiler' : updates ? 'Ayarlar' : 'Künye'}
              </span>}
              {a && (
                <>
                  <Link
                    className="icon open-index"
                    to={referencesPath(a) + (m ? '?liste=kaynaklar' : '')}
                    aria-label="Oyunlar ve kaynaklar"
                  >
                    <Rows3 size={21} />
                  </Link>
                  {!portable && <a
                    className="icon"
                    aria-label="Yazıyı paylaş"
                    href={'satrancokur://share?text=' + encodeURIComponent(share)}
                  >
                    <Share2 size={20} />
                  </a>}
                  <Mark path={page} shelf={shelf} />
                  <button className="icon aa article-settings" onClick={settings} aria-label="Okuma ayarları" aria-haspopup="dialog">
                    <Settings2 size={17} aria-hidden/> Ayarlar
                  </button>
                </>
              )}
              <div ref={progress} className="progress" />
            </div>
            {database ? (databaseId?<DatabaseBoard key={page} id={Number(databaseId)}/>:<DatabaseSearch/>)
              : archive ? <Archive key={page} a={archive}/> : a ? (
              paged?<Magazine key={page} a={a} settings={settings} layoutId={layoutId} title={detailTitle(a)}
                contents={openContents} animation={feedback.animation}>
                <Reading a={a} print/>
              </Magazine>:<>
                {!m && mode==='study' && <StudyDock key={'dock-'+page} a={a}/>}
                <Reading key={page} a={a} m={m} />
              </>
            ) : author || player ? (
              <Profile key={page} author={author} player={player} shelf={shelf} />
            ) : directory ? (
              <References key={page} a={directory} shelf={shelf} />
            ) : (
              updates ? <Updates/> : contents ? <Contents shelf={shelf} number={number}/> : <About />
            )}
          </>
        ) : page === '/' ? (
          <Cover shelf={shelf} guide={showGuide} others={openOthers} settings={settings} number={number} mode={mode} layoutId={layoutId} resumeInline={resumeInline}
            openContents={openContents} animation={feedback.animation}/>
        ) : page === '/yazarlar/' ? (
          <Directory settings={settings} />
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
      {currentStory && !paged && <ArticleNav a={currentStory} open={openContents} pullUp={pullContents} inline={page==='/'}/>}
      {currentStory && quick && <QuickContents key={quick} a={currentStory} inline={page==='/'}
        side={paged || quick==='pull' ? undefined : quick==='others' ? 'right' : 'left'}
        others={quick==='others'} onContents={openContents} close={()=>setQuick(null)}/>}
      {guide && <ReaderGuide mode={mode} settings={settings} close={()=>setGuide(false)}/>}
      {!detail && (
        <nav className="tabs" aria-label="Gezinti">
          {tabs.map(([p, Icon, label]) => (
            <Link
              key={p}
              to={p}
              replace
              aria-current={p === page ? 'page' : undefined}
              onClick={() => {
                if(page===p){window.svsCover?.();window.scrollTo(0, 0);}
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
              <GuideLink open={showGuide}/>
              <button className="icon" onClick={() => showSettings(false)} aria-label="Kapat">
                <X size={22} />
              </button>
            </div>
            <ModeControls mode={mode} choose={chooseMode} feedback={feedback} change={v=>{save('turn',v);setFeedback(v)}}/>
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
            <div className="setting-caption"><ChevronsUpDown size={17} aria-hidden/> Satır aralığı</div>
            <div className="read-modes spacing-options" role="group" aria-label="Satır aralığı">
              {spacings.map(([id, label]) => (
                <button key={id} aria-pressed={spacing === id} onClick={() => {
                  save('spacing', id);
                  setSpacing(id);
                }}>{label}</button>
              ))}
            </div>
            <div className="themes" role="group" aria-label="Tema">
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
            <div className="setting-caption"><ListStart size={17} aria-hidden/> Açılış</div>
            <div className="read-modes launch-options" role="group" aria-label="Açılış">
              {launches.map(([id, label, Icon]) => (
                <button key={id} aria-pressed={launch === id} onClick={() => {
                  save('launch', id);
                  setLaunch(id);
                }}><Icon size={18} aria-hidden/>{label}</button>
              ))}
            </div>
            {archiveEnabled && <div className="turn-options db-setting">
              <button className="turn-motion" role="switch" aria-label="Oyunları otomatik getir" aria-checked={autoGames}
                onClick={()=>{save('autoGames',!autoGames);setAutoGames(!autoGames);}}>
                <Database size={18}/><span>Oyunları otomatik getir</span><i/>
              </button>
            </div>}
            {!portable && <Link className="sync-settings" to="/guncellemeler/" onClick={() => showSettings(false)}>
              <Settings2 size={19} aria-hidden/><span>Dergiyi yenile</span><ChevronRight size={17} aria-hidden/>
            </Link>}
          </div>
        </dialog>
      )}
    </div>
  );
}
