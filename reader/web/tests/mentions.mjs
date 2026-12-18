import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
import {splitChunks} from '../src/lib/split-chunks.js';

const source = fs.readFileSync(new URL('../src/lib/mentions.ts', import.meta.url), 'utf8');
const {outputText} = ts.transpileModule(source, {
  compilerOptions: {module:ts.ModuleKind.ESNext, target:ts.ScriptTarget.ES2020}
});
const {detectMentions} = await import('data:text/javascript;base64,' + Buffer.from(outputText).toString('base64'));

function check(source) {
  const result = detectMentions(source);
  let last = 0;
  for (const match of result) {
    assert.ok(match.index >= last);
    assert.equal(source.slice(match.index, match.end), match.label);
    last = match.end;
  }
  return result;
}

const expected = {
  'aronian-caro-kann.md': 7,
  'at-ve-fil.md': 2,
  'karlsruhe-ve-yol-ayrimlari.md': 1,
  'mar-del-plata-1982.md': 13,
  'selim-palavan.md': 1,
  'satranca-ilk-adim/7-mat-temalari.md': 18,
  'satranca-ilk-adim/8-oyunsonlari.md': 1,
  'satranca-ilk-adim/9-analizli-oyunlar.md': 1
};
const root = new URL('../src/content/', import.meta.url);
const actual = {};
const all = [];
for (const name of fs.readdirSync(root, {recursive:true}).filter(n => n.endsWith('.md'))) {
  const text = fs.readFileSync(new URL(name, root), 'utf8');
  const mentions = check(text);
  const parts = splitChunks(text).flatMap(check);
  const metadata = ({index, end, ...rest}) => rest;
  assert.deepEqual(parts.map(metadata), mentions.map(metadata), name);
  if (mentions.length) actual[name] = mentions.length;
  all.push(...mentions);
}
assert.deepEqual(actual, expected);
const find = (white, black) => all.find(m => m.white === white && m.black === black);
assert.equal(find('Karpov','Timman').year, 1983);
assert.equal(find('Karpov','Timman').event, 'Plovdiv');
assert.equal(find('Karpov','Petrosian').event, 'URS-chT');
assert.equal(find('Li Chao2','Flores').label, 'Li Chao2 - Flores, Di');
assert.equal(find('Doğan','Alaz').event, 'Mersin Açık');
assert.equal(find('Kasparov','Smyslov').event, 'Adaylar finali');
assert.equal(find('Tal','Geller').label, 'Tal, Mihail - Geller, Efim P');
assert.equal(find('Brkic','Matamoros Franco').year, 2023);
assert.equal(find('Alekhine','Lasker').unordered, true);
assert.equal(find('Alekhine','Lasker').year, 1924);
assert.equal(find('Schulder','Boden').year, undefined);
assert.equal(find('Alekhine','Vasic').event, 'Banja Luka');

// Display text and book headings should resolve to the same candidates as
// their Markdown originals. A standalone strong element omits its date.
for (const match of all.filter(m => !m.unordered)) {
  const [single] = check(match.label);
  assert.equal(single?.white, match.white, match.label);
  assert.equal(single?.black, match.black, match.label);
}
for (const dash of ['-', '–', '—', '‑', '−']) {
  const label = 'Keymer, Vincent\u00a0' + dash + '\u00a0Abdusattorov, Nodirbek';
  const [m] = check('♟️🧩 📖 ' + label + ', ½–½, 87th Tata Steel Masters, 2025.');
  assert.equal(m.label, label);
  assert.equal(m.white, 'Keymer');
  assert.equal(m.black, 'Abdusattorov');
  assert.equal(m.result, '1/2-1/2');
  assert.equal(m.event, '87th Tata Steel Masters');
}
assert.equal(check('Karpov – Timman, Plovdiv 1983; Adams–Jones, 2015.').length, 2);
assert.equal(check('Al-Khatib - Doğan, 2023')[0].white, 'Al-Khatib');
assert.equal(check('Alekhine ile Dr. Lasker’in 1924’te oynadığı oyun')[0].unordered,true);
assert.equal(check('Kasparov, Garry – de la Villa, Jesús, 1993')[0].black,'de la Villa');
const [dated]=check('Garry Kasparov – Anatoly Karpov, Moskova 01.07.1985.');
assert.deepEqual([dated.whiteGiven,dated.blackGiven,dated.date,dated.event],['Garry','Anatoly','1985.07.01','Moskova']);
assert.equal(check('Karpov - Timman, 1982-02-13')[0].date,'1982.02.13');
assert.equal(check('Karpov - Timman, 1982-02-31')[0].date,undefined);
for (const noise of [
  '[Event "Lasker – Chigorin 1895"]\n[White "Emanuel Lasker"]\n[Black "Mikhail Chigorin"]',
  '[Tal - Geller, 1979](https://example.org/game)',
  '![Tal - Geller, 1979](images/photo.jpg)',
  '<a href="/oyun/">Tal - Geller, 1979</a>',
  'Caro-Kann', 'Şah-Hint', 'Beyaz - Siyah', '1. e4 e5 2. Nf3 Nc6 1-0',
  'Moskova’da Dr. Lasker, Capablanca, Rubinstein turnuvaya katıldı.',
  'Tal ile Petrosian 1962’de fotoğraflandı.', '**Dimitrov**, 1971',
  'Internationales Kaiser-Jubiläums-Schachturnier, Wien 1898',
]) assert.deepEqual(check(noise), [], noise);
console.log(all.length + ' citations verified in bundled articles and chapters, including rendered text and PGN comments.');
