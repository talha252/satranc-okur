import { library, matches, type Match } from './catalog';
import { articlePath, type Article } from './data/articles';
import { fold } from './lib/archive-search.js';

const slug = (name: string) => fold(name).replace(/ /g, '-');
export const authorName = (name: string) => name.replace(/^(FM|GM)\s+/, '');
export const authorPath = (name: string) => '/yazar/' + slug(authorName(name)) + '/';
export const initials = (name: string) => {
  const words = authorName(name).split(' ');
  return (words[0][0] + (words.length > 1 ? words[words.length - 1][0] : '')).toLocaleUpperCase('tr');
};
const bylineNames = [...new Set(library.flatMap((a) => [a.author, a.translator]).filter(Boolean))];
export const authors = bylineNames
  .map((name) => {
    const written = library.filter((a) => a.author === name);
    const stories = written.filter((a) => !a.unlisted);
    const sections = written.filter((a) => a.unlisted);
    const translated = library.filter((a) => a.translator === name);
    const games = matches.filter((m) => !m.reference && written.includes(m.article));
    return { name, stories, sections, translated, games, path: authorPath(name) };
  })
  .sort((a, b) => authorName(a.name).localeCompare(authorName(b.name), 'tr'));
export type Author = (typeof authors)[number];

// Only merge distinct spellings when the source identifies the same player.
// In particular, Ed. Lasker and Emanuel Lasker have separate records.
const aliases: Record<string, string> = {
  'Bobby Fischer': 'Robert James Fischer',
  Alekhine: 'Alexander Alekhine',
  Steinitz: 'Wilhelm Steinitz',
  Petrosian: 'Tigran Petrosian',
  Timman: 'Jan Timman',
  Karpov: 'Anatoly Karpov',
  Andersson: 'Ulf Andersson',
  Polugaevsky: 'Lev Polugaevsky',
  Korchnoi: 'Viktor Korchnoi',
  Aronian: 'Levon Aronian',
  Portisch: 'Lajos Portisch',
  'Miguel Quinteros': 'Miguel Angel Quinteros',
};
const canonical = (name: string) => aliases[name] ?? name;
export const example = (m: Match) => m.game.white === 'Beyaz' && m.game.black === 'Siyah';
const unnamed = new Set(['Beyaz', 'Siyah', 'N.N.', 'Danışanlar', '?']);
const names = [
  ...new Set(
    matches
      .flatMap((m) => [m.game.white, m.game.black])
      .map(canonical)
      .filter((n) => !unnamed.has(n)),
  ),
];
const pathFor = (name: string) => '/oyuncu/' + slug(canonical(name)) + '/';
export const players = names.map((name) => {
  const games = matches.filter((m) => [m.game.white, m.game.black].some((n) => canonical(n) === name));
  const articles = [...new Set(games.map((g) => g.article))];
  return { name, games, articles, path: pathFor(name) };
});
export type Player = (typeof players)[number];
export const playerPath = (name: string) => (names.includes(canonical(name)) ? pathFor(name) : '');
export const playerAuthor = (name: string) => authors.find((a) => authorName(a.name) === canonical(name));
export function findAuthors(query: string) {
  const terms = fold(query).split(' ').filter(Boolean);
  return terms.length ? authors.filter((a) => terms.every((t) => fold(a.name).includes(t))) : [];
}
export const referencesPath = (a: Article) => '/dizin' + articlePath(a);
export const publishedUrl = (a: Article, m?: Match) =>
  m?.reference?.citation ?? 'https://satrancvs.com' + articlePath(a) + (m ? '#' + m.game.id : '');

// Titles describe the cited material, not necessarily the game being read.
// Keep a source only if the underlying issue still contains that citation.
const references = [
  ['Fischer – Garcia Palermo · Simultane', 'https://www.chessgames.com/perl/chessgame?gid=1279196'],
  ['Mar del Plata · Zenón Franco', 'https://es.chessbase.com/post/zenon-franco-683-magistral-clarin-1982'],
  ['Oscar Panno · Video kanalı', 'https://www.youtube.com/@GMOscarPanno'],
  ['Carlos Garcia Palermo', 'https://www.ara.org.ar/chs/ajedrez/perlas/#PA32'],
  ['Satrançta sezgi · Niels Lauritsen', 'https://en.chessbase.com/post/the-true-secret-of-intuition-in-che'],
  ['Satranca İlk Adım · PDF', 'https://www.analizsatranc.com/files/satrancailkadim.pdf'],
  ['İstanbul Satranç Derneği · Selim Palavan', 'https://www.isd1943.org.tr/selim-palavan/'],
  ['Satrançsever · 2016', 'https://www.satrancdukkanim.com/satranc-dergisi-satrancsever-pmk14'],
  ['Satranchess · 2022', 'https://www.satranchess.com/'],
];
export function sourcesFor(a: Article) {
  const body = [a.note, ...a.chunks].join('\n');
  const links = references.filter(([, url]) => body.includes(url));
  if (body.includes('embed/E48r-JTSAVM?start=707'))
    links.push(['Timman, Andersson ve Ree · 1979', 'https://www.youtube.com/watch?v=E48r-JTSAVM&t=707s']);
  return [['Satranç vs. · ' + (a.unlisted ? 'Bölüm' : 'Yazı'), publishedUrl(a)], ...links];
}
