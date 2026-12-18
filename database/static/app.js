'use strict';
const get = selector => document.querySelector(selector);
const form = get('#filters');
const results = get('#results');
const games = get('#games');
const message = get('#message');
const pages = get('.pages');
const download = get('.export');
const keys = ['player', 'opponent', 'event', 'year', 'eco'];
const pageSize = 24;
const fmt = n => Number(n).toLocaleString('tr-TR');
const make = (type, text, cls) => {
  const element = document.createElement(type);
  if (text != null) element.textContent = text;
  if (cls) element.className = cls;
  return element;
};
function icon(key) {
  const ns = 'http://www.w3.org/2000/svg';
  const node = document.createElementNS(ns, 'svg');
  const use = document.createElementNS(ns, 'use');
  use.setAttribute('href', '#' + key);
  node.setAttribute('aria-hidden', 'true');
  node.append(use);
  return node;
}
function external(text, href) {
  const a = make('a', text);
  if (/^https:\/\//i.test(href)) {
    a.href = href;
    a.rel = 'noreferrer noopener';
    a.target = '_blank';
  }
  return a;
}
async function stats() {
  try {
    const r = await fetch('api/v1/stats');
    if (!r.ok) throw Error();
    const data = await r.json();
    get('#count').textContent = fmt(data.count) + ' oyun';
    for (const src of data.sources) {
      const row = make('div');
      const years = Array.isArray(src.years) ? src.years.join('–') : src.years;
      row.append(external(src.name, src.url),
        make('span', [years, fmt(src.count) + ' oyun'].filter(Boolean).join(' · ')),
        external(src.license, src.license_url));
      get('#credits').append(row);
    }
  } catch {
    get('#credits').append(make('p', 'Kaynak bilgisi şu an alınamadı.'));
  }
}
function gameRow(game) {
  const id = String(game.id);
  if (!/^\d+$/.test(id)) return;
  const link = make('a', null, 'match');
  link.href = 'game.html?id=' + id;
  const players = make('div', null, 'players');
  players.append(make('span', game.white), make('span', game.black));
  const where = make('div', null, 'where');
  const known = s => !!s && s !== '?' && s !== '-';
  const title = [...new Set([game.event, game.site].filter(known))].join(' · ');
  const date = /^\d{4}[.-]\d{2}[.-]\d{2}$/.test(game.date)
    ? game.date.split(/[.-]/).reverse().join('.') : game.year || game.date?.slice(0,4);
  const detail = [date, known(game.round) && 'Tur ' + game.round, game.eco].filter(known);
  where.append(make('span', title), make('small', detail.join(' · ')));
  const score = (game.result || '*').replaceAll('1/2', '½').replace('-', '–');
  link.append(players, where, make('span', score, 'result'), icon('next'));
  const pgn = make('a', null, 'save');
  pgn.href = 'api/v1/games/' + id + '.pgn';
  pgn.setAttribute('aria-label', game.white + ' – ' + game.black + ' PGN indir');
  pgn.title = 'PGN indir';
  pgn.append(icon('down'));
  const item = make('li');
  item.append(link, pgn);
  games.append(item);
}
let pending;
let offset = 0;
let active;
let previous;
async function run(params, focus = false) {
  previous = location.search;
  pending?.abort();
  form.elements.player.setCustomValidity('');
  const req = pending = new AbortController();
  const query = new URLSearchParams();
  for (const k of keys) {
    const input = form.elements.namedItem(k);
    const value = (params.get(k) || '').trim().slice(0, input.maxLength);
    input.value = k === 'eco' ? value.toUpperCase() : value;
    if (value) query.set(k, input.value);
  }
  active = new URLSearchParams(query);
  results.hidden = !query.size;
  if (results.hidden) return;
  offset = /^\d{1,7}$/.test(params.get('offset')) ? Number(params.get('offset')) : 0;
  query.set('limit', pageSize);
  query.set('offset', offset);
  download.hidden = pages.hidden = true;
  games.replaceChildren();
  message.textContent = 'Kayıtlar aranıyor…';
  results.setAttribute('aria-busy', 'true');
  if (focus) get('#heading').focus({preventScroll:true});
  try {
    const r = await fetch('api/v1/search?' + query, { signal: req.signal });
    if (!r.ok) throw Error(String(r.status));
    const data = await r.json();
    if (req.signal.aborted) return;
    if (!data.items.length) {
      message.textContent = 'Eşleşen oyun bulunamadı. Bir filtreyi kaldırmayı veya soyadına göre aramayı deneyin.';
    } else {
      message.textContent = '';
      for (const game of data.items) gameRow(game);
      try { sessionStorage.setItem('okur-search-url', location.href); } catch {}
      download.href = 'api/v1/export.pgn?' + query;
      download.hidden = false;
    }
    pages.hidden = !(data.more || offset);
    get('#prev').disabled = !offset;
    get('#forward').disabled = !data.more;
    get('.pages span').textContent = 'Sayfa ' + (1 + Math.floor(offset/pageSize));
  } catch (error) {
    if (req.signal.aborted) return;
    message.textContent = error.message === '429' ? 'Çok sık arama yapıldı. Biraz bekleyip tekrar deneyin.'
      : ['400','422'].includes(error.message) ? 'Arama alanlarını kontrol edin veya daha belirgin bir ifade girin.'
      : 'Arşive ulaşılamadı.';
    const retry = make('button', 'Yeniden dene');
    retry.addEventListener('click', () => run(params, true));
    message.append(retry);
  } finally {
    if (!req.signal.aborted) {
      results.setAttribute('aria-busy', 'false');
      if (focus) results.scrollIntoView({block:'start'});
    }
  }
}
function navigate(params) {
  const next = location.pathname + (params.size ? '?' + params : '');
  if (next !== location.pathname + location.search) history.pushState(null, '', next);
  run(params, true);
}
function page(delta) {
  const query = new URLSearchParams(active);
  const start = Math.max(0, offset + delta * pageSize);
  if (start) query.set('offset', start);
  navigate(query);
}
get('#prev').addEventListener('click', () => page(-1));
get('#forward').addEventListener('click', () => page(1));
form.addEventListener('reset', () => {
  for (const k of keys) form.elements.namedItem(k).setCustomValidity('');
  navigate(new URLSearchParams());
});
form.addEventListener('input', () => form.elements.player.setCustomValidity(''));
form.addEventListener('submit', e => {
  e.preventDefault();
  const params = new URLSearchParams();
  for (const [k,v] of new FormData(form)) if (v.trim()) params.set(k,v.trim());
  if (!params.size) {
    form.elements.player.setCustomValidity('En az bir alan doldurun.');
    form.reportValidity();
    return;
  }
  navigate(params);
});
for (const a of document.querySelectorAll('.examples a')) {
  a.addEventListener('click', e => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    form.elements.player.setCustomValidity('');
    navigate(new URL(a.href).searchParams);
  });
}
window.addEventListener('popstate', () => {
  if (previous !== location.search) run(new URLSearchParams(location.search));
});
stats();
run(new URLSearchParams(location.search), !!location.search && !location.hash);
