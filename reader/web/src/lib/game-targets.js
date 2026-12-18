// Both the reader and search use these keys. Keep published #oyun-… URLs valid.
export function gameTargets(chunks = []) {
  const seen = new Set();
  const games = [];
  chunks.forEach((chunk, at) => {
    if (!chunk.trim().startsWith('[Event ')) return;
    const tags = Object.fromEntries(Array.from(chunk.matchAll(/^\[(\w+)\s+"([^"]*)"\]\s*$/gm), m => [m[1], m[2]]));
    const watch = /^(player|study)$/i.test(tags.View ?? '');
    const round = tags.Round || String(games.length + 1);
    const base = 'oyun-' + round + (watch ? '-izle' : '');
    let id = base;
    for (let n = 2; seen.has(id); n++) id = base + '-' + n;
    seen.add(id);
    const full = name => (name ?? '').split(',').map(s => s.trim()).filter(Boolean).reverse().join(' ');
    games.push({
      at, id, round, watch, hasRound: !!tags.Round, white: full(tags.White), black: full(tags.Black),
      year: tags.Date?.match(/\b\d{4}\b/)?.[0] ?? '', event: tags.Event ?? '', place: tags.Site ?? '',
      // Keep anonymous book examples distinct, even when colors and dates match.
      key: tags.White === 'Beyaz' && tags.Black === 'Siyah' ? 'example|' + id :
        [tags.White, tags.Black, tags.Date, tags.Round].join('|'),
    });
  });
  return games;
}

// A printed score and its playable copy represent one game. Prefer the
// interactive view. A paired puzzle stays with its introduction.
export function analysisGames(chunks = []) {
  const byKey = new Map();
  for (const game of gameTargets(chunks)) {
    if (!game.white || !game.black || !/^oyun-[a-z0-9.-]+$/.test(game.id)) continue;
    if (game.watch || !byKey.has(game.key)) byKey.set(game.key, game);
  }
  return [...byKey.values()];
}

export function gamePath(slug, id) {
  return '/oyun/' + slug + '/' + id + '/';
}

// Copyable author links remain valid before a new article has a slug.
// Resolve them only when rendering the published article and its game pages.
export function linkAnnotations(chunks, slug) {
  if (!slug) return chunks;
  const byKey = new Map(analysisGames(chunks).map(game => [game.key, game.id]));
  const byId = new Map(gameTargets(chunks).map(g => [g.id, byKey.get(g.key)]));
  return chunks.map(chunk => chunk.replace(/\]\(#(oyun-[a-z0-9.-]+?)(?:-hamle-(\d{1,5}))?\)/g,
    (original, id, ply) => {
      const target = byId.get(id);
      if (!target) return original;
      return '](' + gamePath(slug, target) + (ply ? '#hamle-' + ply : '') + ')';
    }));
}
