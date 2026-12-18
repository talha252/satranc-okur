const el = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const id = params.get('id');
const clean = value => String(value ?? '').trim().replace(/^\?+$/, '');
const name = value => clean(value).replace(/^([^,]+),\s*(.+)$/, '$2 $1') || 'Bilinmiyor';
const results = {'1-0': '1–0', '0-1': '0–1', '1/2-1/2': '½–½'};
const pieces = {p:'piyon', n:'at', b:'fil', r:'kale', q:'vezir', k:'şah'};
const text = (node, content) => { node.textContent = content; return node; };
const tag = (type, value = '') => text(document.createElement(type), value);
const files = 'abcdefgh';
let ply = 0, moves = [], flipped = false, noticeTimeout;
const moveButtons = [];
for (const icon of document.querySelectorAll('svg')) icon.setAttribute('viewBox', '0 0 24 24');

try {
  const previous = sessionStorage.getItem('okur-search-url');
  if (previous) {
    const search = new URL(previous);
    const base = new URL('./', location.href);
    if (search.origin === base.origin && [base.pathname, base.pathname+'index.html'].includes(search.pathname)) {
      el('back').href = search.href;
      if (history.length > 1 && document.referrer === previous) {
        el('back').onclick = event => {
          if (event.metaKey || event.shiftKey || event.ctrlKey || event.altKey) return;
          event.preventDefault();
          history.back();
        };
      }
    }
  }
} catch { /* Storage is optional. */ }

function external(id, uri) {
  try {
    const url = new URL(uri);
    if (url.protocol !== 'https:' || url.username || url.password) return;
    el(id).href = url.href;
    el(id).hidden = false;
  } catch { /* Show credit even when the source lacks a direct link. */ }
}

function metadata(g) {
  const event = clean(g.event);
  const site = clean(g.site);
  const regularDate = /^(\d{4})[.-](\d\d)[.-](\d\d)$/.exec(g.date);
  const when = regularDate ? [regularDate[3],regularDate[2],regularDate[1]].join('.') : clean(g.year);
  const info = [event, site && !event.includes(site) && !/^https?:/i.test(site) && site,
    when, clean(g.round) && 'Tur ' + clean(g.round)];
  text(el('context'), info.filter(Boolean).join(' · '));
  const white = name(g.white), black = name(g.black);
  text(el('white'), white);
  text(el('black'), black);
  text(el('result'), Object.hasOwn(results, g.result) ? results[g.result] : '–');
  text(el('eco'), clean(g.eco));
  document.title = white + ' – ' + black + ' · Satranç Okur';
  text(el('credit'), [clean(g.source),clean(g.original_source)].filter(Boolean).join(' · '));
  text(el('license'), clean(g.license));
  external('license', g.license_url);
  external('source', g.source_url);
  el('pgn').href = 'api/v1/games/' + id + '.pgn';
  el('pgn').download = 'satranc-okur-' + id + '.pgn';
  el('game').hidden = false;
  el('status').hidden = true;
}

function draw(fen, last, label) {
  const board = el('board');
  const map = fen.split(' ')[0].replaceAll('/','').replace(/[1-8]/g, n => '.'.repeat(Number(n)));
  const squares = document.createDocumentFragment();
  const description = [label, flipped ? 'Siyah altta' : 'Beyaz altta'];
  for (let i = 0; i < 64; i++) {
    const j = flipped ? 63-i : i;
    const rank = 8 - Math.floor(j/8), file = files[j%8], at = file+rank;
    const cell = tag('div');
    cell.dataset.square = at;
    if ((rank+j%8)%2) cell.classList.add('dark');
    if (last && [last.from,last.to].includes(at)) cell.classList.add('marked');
    const p = map[j];
    if (p !== '.') {
      const image = tag('img'), white = p === p.toUpperCase();
      image.src = 'pieces/' + (white ? 'w' : 'b') + p.toUpperCase() + '.png';
      image.alt = '';
      cell.append(image);
      description.push(at + (white ? ' beyaz ' : ' siyah ') + pieces[p.toLowerCase()]);
    }
    if (i%8 === 0) cell.append(tag('small', rank));
    if (i >= 56) {
      const mark = tag('small', file);
      mark.className = 'file';
      cell.append(mark);
    }
    squares.append(cell);
  }
  board.setAttribute('aria-label', description.join(', '));
  board.replaceChildren(squares);
  el('lichess').href = 'https://lichess.org/analysis/' + fen.replace(/ /g,'_');
}

function select(next) {
  moveButtons[ply]?.removeAttribute('aria-current');
  ply = Math.max(0, Math.min(moves.length, next));
  const last = moves[ply-1];
  const label = last ? moveButtons[ply].getAttribute('aria-label') : 'Başlangıç';
  draw(last ? last.after : moves[0].before, last, label);
  text(el('position'), label);
  el('prev').disabled = el('first').disabled = !ply;
  el('next').disabled = el('last').disabled = ply === moves.length;
  // Scroll only the scoresheet. The board stays in the same place on mobile.
  const list = el('moves');
  if (last) {
    const btn = moveButtons[ply];
    btn.setAttribute('aria-current','step');
    const delta = btn.getBoundingClientRect().top - list.getBoundingClientRect().top;
    if (delta < 0 || delta+btn.offsetHeight > list.clientHeight) {
      list.scrollTop += delta - (list.clientHeight-btn.offsetHeight)/2;
    }
  } else list.scrollTop = 0;
  const url = new URL(location.href);
  if (ply) url.searchParams.set('ply', ply); else url.searchParams.delete('ply');
  if (url.href !== location.href) {
    try { history.replaceState(null, '', url); } catch { /* Some browsers limit rapid updates. */ }
  }
}

function warning(message) {
  text(el('warning'), message);
  el('warning').hidden = false;
}

async function play(record) {
  const {Chess} = await import('./vendor/chess.js');
  const chess = new Chess();
  if (!record.pgn || record.pgn.length > 262144) throw Error('PGN');
  let partial = false;
  try { chess.loadPgn(record.pgn); } catch { partial = true; }
  moves = chess.history({verbose:true});
  if (!moves.length) throw Error('PGN');
  if (partial) warning('Kayıtta geçersiz hamle var. Son geçerli konuma kadar ilerleyebilirsin.');
  else if (chess.getHeaders().Result !== record.result || !Object.hasOwn(results,record.result))
    warning('Oyun sonucu doğrulanamadı.');
  let row;
  moves.forEach((move, i) => {
    const number = move.before.split(' ')[5];
    if (!i || move.color === 'w') {
      row = tag('div');
      row.className = 'pair';
      row.append(tag('span', number + '.'));
      if (move.color === 'b') row.append(tag('span','…'));
      el('moves').append(row);
    }
    const button = tag('button', move.san);
    button.setAttribute('aria-label', number + (move.color === 'w' ? '. ' : '… ') + move.san);
    button.onclick = () => select(i+1);
    moveButtons[i+1] = button;
    row.append(button);
  });
  el('first').onclick = () => select(0);
  el('prev').onclick = () => select(ply-1);
  el('next').onclick = () => select(ply+1);
  el('last').onclick = () => select(moves.length);
  el('flip').onclick = () => {
    flipped = !flipped;
    el('flip').setAttribute('aria-pressed', String(flipped));
    select(ply);
  };
  document.addEventListener('keydown', e => {
    if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
    const actions = {ArrowLeft:'prev', ArrowRight:'next', Home:'first', End:'last'};
    if (!Object.hasOwn(actions,e.key)) return;
    e.preventDefault();
    el(actions[e.key]).click();
  });
  for (const id of ['replay','score','lichess','share']) el(id).hidden = false;
  const start = Number(params.get('ply'));
  select(Number.isInteger(start) && start >= 0 && start <= moves.length ? start : 0);
}

el('share').onclick = async () => {
  const url = new URL(location.href);
  url.searchParams.set('ply',ply);
  try {
    if (navigator.share) return await navigator.share({title: document.title, url:url.href});
    await navigator.clipboard.writeText(url.href);
    text(el('notice'),'Konum bağlantısı kopyalandı');
    clearTimeout(noticeTimeout);
    noticeTimeout = setTimeout(() => text(el('notice'),''),2000);
  } catch (e) {
    if (e.name !== 'AbortError') window.prompt('Konum bağlantısı', url.href);
  }
};

async function load() {
  if (!/^\d{1,18}$/.test(id)) return text(el('status'),'Geçerli bir oyun seç.');
  try {
    const response = await fetch('api/v1/games/' + id);
    if (response.status === 404) return text(el('status'),'Bu oyun bulunamadı.');
    if (response.status === 429) return text(el('status'),'Lütfen biraz bekleyip tekrar dene.');
    if (!response.ok) throw Error('API');
    const record = await response.json();
    metadata(record);
    try { await play(record); }
    catch { warning('Bu kayıt tahtada açılamadı. Hamleleri PGN dosyasında inceleyebilirsin.'); }
  } catch { text(el('status'),'Arşive ulaşılamadı. Sayfayı yenileyerek tekrar dene.'); }
}
load();
