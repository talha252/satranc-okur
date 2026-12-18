import type { Article } from './data/articles';
import { splitChunks } from './lib/split-chunks';
import { analysisGames } from './lib/game-targets';

function check(condition: unknown): asserts condition {
  if (!condition) throw new Error('Invalid publication data');
}

const slug = /^[a-z0-9][a-z0-9_-]{0,179}(?:\/[a-z0-9][a-z0-9_-]{0,179})?$/;
export const safeImage = (path: string) =>
  typeof path === 'string' && /^\/?images\/[a-zA-Z0-9_-]{1,160}\.(?:jpe?g|png|gif|webp)$/i.test(path);

export function safeHref(value: string): boolean {
  if (typeof value !== 'string' || value.length > 2048 || /[\s\\<>"\x00-\x1f\x7f]/.test(value)) return false;
  if (/^#[-\w.]+$|^\/[-\w./]*(?:#[-\w.]+)?$/.test(value)) return !value.includes('//') && !value.includes('..');
  if (!/^https?:\/\/[\w-]/i.test(value)) return false;
  try {
    const url = new URL(value);
    return !url.username && !url.password && !!url.hostname;
  } catch { return false; }
}

// Diagrams can intentionally omit kings, so check the notation rather than game legality.
function fen(value: string) {
  check(typeof value === 'string' && /^(?:[rnbqkpRNBQKP1-8]{1,8}\/){7}[rnbqkpRNBQKP1-8]{1,8} [wb] (?:-|[KQkq]{1,4}) (?:-|[a-h][36]) \d{1,5} \d{1,5}$/.test(value));
  return value;
}

function text(value: unknown, limit = 512, rich = false) {
  check(typeof value === 'string' && value.length <= limit && value.trim().length && (rich || !value.includes('<')) &&
    !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]|&(?:#|[a-zA-Z0-9]+;)/.test(value));
  return value;
}

// Only the magazine's inert typography survives as HTML. Replace the legacy
// YouTube embed with plain metadata for Video's outbound link.
const typography = /<\/?(?:b|strong|em|sup|sub|pre|figcaption|figure)>|<br\s*\/?>|<\/(?:span|i)>|<(?:span|i)(?: lang="[a-z]{2,3}"| class="keep-case")?>/g;
const video = /<iframe src="https:\/\/www\.youtube\.com\/(embed\/[\w-]{11}(?:\?start=\d{1,6}(?:&end=\d{1,6})?)?)" title="([^"<>\n]{1,200})" allowfullscreen loading="lazy"><\/iframe>/g;
function markup(value: string, limit = 8192) {
  const body = text(value, limit, true).replace(/\r\n?/g, '\n')
    .replace(video, '[Video "$2"] $1')
    .replace(/<figure class="video-embed"(?: data-poster="([^"]+)")?>/g, (_, poster) => {
      check(!poster || safeImage(poster));
      return poster ? '<figure data-poster="' + poster + '">' : '<figure>';
    });
  const rest = body.replace(typography, '')
    .replace(/<figure data-poster="\/?images\/[\w-]+\.(?:jpe?g|png|gif|webp)">/gi, '')
    .replace(/<(https?:\/\/[^<>\s"]+)>/g, (_, url) => { check(safeHref(url)); return ''; });
  check(!rest.includes('<') && !/^[ \t]*\[[^\]\n]+\]:/m.test(body));
  for (const m of body.matchAll(/\]\(\s*([^\s)]+)/g)) check(safeImage(m[1]) || safeHref(m[1]));
  for (const m of body.matchAll(/!\[[^\]\n]*\]\(\s*([^\s)]+)/g)) check(safeImage(m[1]));
  for (const m of body.matchAll(/\[FEN\s+"([^"]*)"\]/gi)) fen(m[1]);
  for (const m of body.matchAll(/^\[Round\s+"([^"]*)"\]/gm)) check(/^[a-z0-9.-]{1,40}$/.test(m[1]));
  return body;
}

/** Only registered fields are copied. Reject the incoming snapshot on validation failure. */
export function normalizeArticle(row: any): Article {
  check(row && !row.draft && !row.unlisted && /^[A-Za-z0-9_-]+$/.test(text(row.id, 96)) &&
    !(row.id in Object.prototype) && slug.test(text(row.slug)) && Number.isSafeInteger(row.issue) && row.issue > 0);
  let md = markup(row.markdown, 2 * 1024 * 1024);
  // A legacy magazine snapshot may reference the original portrait.
  const portrait = /images\/selim-palavan\.jpg\b/i;
  if (row.id === 'palavan') {
    md = md.split('\n').map(line => line.startsWith('![') && portrait.test(line)
      ? '![Tokatlıyan Oteli](images/Tokatliyan.jpg "Tokatlıyan Oteli · Tarihsiz kartpostal · Kamu malı · Wikimedia Commons")' : line).join('\n');
  }
  check((md.match(/\n[ \t]*\n/g) || []).length <= 4096);
  const chunks: string[] = splitChunks(md);
  // Retain the reader's existing cross-reference when fetching the original source.
  if (row.id === 'aronian' && analysisGames(chunks).some(g => g.id === 'oyun-2-izle' &&
      g.white === 'Levon Aronian' && g.black === 'Vincent Keymer')) {
    chunks.forEach((part, i) => {
      chunks[i] = part.replace('Bu varyantı 4. hamledeki notla kıyaslayınız.',
        'Bu varyantı [4. hamledeki notla](#oyun-2-izle-hamle-7) kıyaslayınız.');
    });
  }
  const a: Article = {
    id: row.id, slug: row.slug, issue: row.issue, date: row.date === '' ? '' : text(row.date, 96),
    title: text(row.title), author: text(row.author), body: [], chunks,
  };
  for (const key of ['cat','translator','authorLabel','authorLang','listLabel','listNo','thumbAlt','diagramAlt'] as const)
    if (row[key] != null) a[key] = text(row[key]);
  for (const key of ['dek','excerpt','note','diagramCaption'] as const)
    if (row[key] != null) a[key] = markup(row[key]);
  if (row.cats != null) {
    check(Array.isArray(row.cats) && row.cats.length <= 32);
    a.cats = row.cats.map(item => text(item));
  }
  if (row.titleLines != null) {
    check(Array.isArray(row.titleLines) && row.titleLines.length === 2);
    a.titleLines = [text(row.titleLines[0]), text(row.titleLines[1])];
  }
  if (row.credit != null) {
    check(safeHref(row.credit.href));
    a.credit = { text: text(row.credit.text), href: row.credit.href };
  }
  if (row.photo === true) a.photo = true;
  if (row.thumb != null) { check(safeImage(row.thumb)); a.thumb = portrait.test(row.thumb) ? 'images/Tokatliyan.jpg' : row.thumb; }
  if (row.diagram != null) a.diagram = fen(row.diagram);
  if (row.diagramOrientation === 'white' || row.diagramOrientation === 'black') a.diagramOrientation = row.diagramOrientation;
  const square = (s: string) => { check(/^[a-h][1-8]$/.test(text(s, 2))); return s; };
  if (row.diagramArrow) a.diagramArrow = { from: square(row.diagramArrow.from), to: square(row.diagramArrow.to) };
  if (row.diagramBadge) {
    check(/^[?!]{1,2}$/.test(text(row.diagramBadge.glyph, 2)));
    a.diagramBadge = { square: square(row.diagramBadge.square), glyph: row.diagramBadge.glyph };
  }
  return a;
}

