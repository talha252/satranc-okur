import { simul } from './data/related';
import { ARTICLES, LISTED, articlePath, type Article } from './data/articles';
import { analysisGames, gamePath, type GameTarget } from './lib/game-targets';
import { fold, indexArchive, searchArchive } from './lib/archive-search.js';
import { Chess } from 'chess.js';

export const cover = LISTED.find((a) => a.id === 'kapak')!;
export const issue = LISTED.filter((a) => a !== cover);
export const chapters = ARTICLES.filter(
  (a) => a.unlisted && !a.draft && a.slug.startsWith('satranca-ilk-adim/'),
);
export const library = [...LISTED, ...chapters];
export type Match = { article: Article; game: GameTarget; path: string; reference?: typeof simul };
export const matches: Match[] = library.flatMap((article) =>
  analysisGames(article.chunks).map((game) => ({ game, article, path: gamePath(article.slug, game.id) })),
);
export const linkedScore: Match = {
  article: cover,
  game: analysisGames(simul.chunks)[0],
  path: gamePath(cover.slug, simul.anchor),
  reference: simul,
};
if (cover.chunks.some((c) => c.includes(simul.citation))) matches.push(linkedScore);
export const gamesFor = (a: Article) => matches.filter((m) => !m.reference && m.article === a);
export const inArticle = (m: Match) => articlePath(m.article) + '#' + (m.reference?.anchor ?? m.game.id);
export const byPath = new Map(matches.map((g) => [g.path, g]));
export const articles = new Map(library.map((a) => [articlePath(a), a]));
const archive = indexArchive(LISTED, analysisGames);
// Only the chapters linked from the book's public table of contents enter this local index.
const book = indexArchive(
  chapters.map((a) => ({ ...a, unlisted: false })),
  analysisGames,
);
export const searchArticles = (q: string): Article[] =>
  searchArchive([...archive, ...book], { query: q }).map((r) => articles.get(articlePath(r.article)));
const texts = matches.map(({ game: g, article: a, reference }) =>
  fold(
    [
      g.white,
      g.black,
      g.event,
      g.place,
      g.year,
      reference ? 'Bobby Fischer' : a.title,
      reference ? '' : a.author,
    ].join(' '),
  ),
);
export const searchGames = (q: string) => {
  const terms = fold(q).split(' ').filter(Boolean);
  if (!terms.length) return q.trim() ? [] : matches;
  return matches.filter((m, i) => terms.every((t) => texts[i].includes(t)));
};

const photos = {
  kapak: 'jan-timman-1973',
  karlsruhe: 'salon',
  zebra: 'three-zebras-drinking',
  palavan: 'selim-palavan',
  atfil: 'at-fil',
  aronian: 'levon-aronian-2023',
  giris: 'editor',
  'ilk-adim': 'lucena-1497',
};
export const photo = (a: Article) => '/images/' + (photos[a.id] ?? 'lucena-1497') + '.jpg';
const times = new Map(
  library.map((a) => {
    const count =
      (a.chunks || a.body)
        .join(' ')
        .replace(/^\[.*?\]$/gm, '')
        .replace(/https?:\S+/g, '')
        .match(/\p{L}{2,}/gu)?.length || 0;
    return [a.id, Math.max(1, Math.ceil(count / 200))];
  }),
);
export const minutes = (a: Article) => times.get(a.id) + ' dk';
export const venue = (g: GameTarget) =>
  [
    ...new Set([g.place || g.event, g.year, g.hasRound && g.round + '. tur'].filter((v) => v && v !== '?')),
  ].join(' · ');

// Thumbnails use each problem's initial position, never a solution. Full scores
// without a setup diagram show the opening after at most 16 half moves.
const snapshots = new Map<string, string[]>();
export function thumbnail({ path, article, game }: Match) {
  if (snapshots.has(path)) return snapshots.get(path)!;
  const chunks = byPath.get(path)?.reference?.chunks ?? article.chunks;
  const header = chunks[game.at];
  const fen = header.match(/^\[FEN "([^"]+)"/m)?.[1];
  const chess = new Chess();
  if (fen) chess.load(fen);
  else {
    let score = (chunks[game.at + 1] ?? '').replace(/\{[^}]*\}/g, ' ');
    while (/\([^()]*\)/.test(score)) score = score.replace(/\([^()]*\)/g, ' ');
    const tokens = score
      .replace(/\d+\.+|\$\d+|[!?]/g, ' ')
      .trim()
      .split(/\s+/);
    for (const token of tokens.slice(0, 16)) {
      try {
        chess.move(token);
      } catch {
        break;
      }
    }
  }
  const cells = chess
    .board()
    .flat()
    .map((p) => (p ? p.color + p.type.toUpperCase() : ''));
  snapshots.set(path, cells);
  return cells;
}
