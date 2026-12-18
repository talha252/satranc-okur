// Kapsam filtresi ve Türkçe küçük harfle alan içi arama.
// Türkçe klavyesi olmayan okurlar için "Doğan" ve "Dogan" da eşleşir.
export function fold(value) {
  return String(value ?? '').toLocaleLowerCase('tr').normalize('NFD')
    .replace(/\p{M}/gu, '').replace(/ı/g, 'i').replace(/ł/g, 'l')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

function prose(s) {
  return s.replace(/<!--[\s\S]*?-->/g, ' ').replace(/<[^>]*>/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\[(?:FEN|SetUp|Player|Orientation|Result)\s+"[^"]*"\]/gi, ' ')
    .replace(/\[\w+\s+"([^"]*)"\]/g, '$1');
}

// Derleme aşamasında değil, yayın listesi yüklendiğinde bir kez hazırlanır.
export function indexArchive(articles, gameTargets) {
  return articles.filter(a => !a.draft && !a.unlisted).map(article => {
    const categories = article.cats ?? (article.cat ? [article.cat] : []);
    const games = new Map();
    for (const g of gameTargets(article.chunks || [])) {
      if (!g.white || !g.black || !g.id) continue;
      // Hedef kimliğinde kullanılan sıra sayısını gerçek tur numarası gibi göstermeyelim.
      const round = article.chunks[g.at]?.match(/^\[Round\s+"([\d.]+)"\]/m)?.[1] || '';
      const text = fold([g.white, g.black, g.event, g.place, g.year, round].join(' '));
      const key = g.key || g.id;
      if (!games.has(key) || g.watch) games.set(key, { ...g, round, text });
    }
    const targets = Array.from(games.values());
    const fields = [
      fold(article.title),
      fold([article.author, article.translator, article.credit?.text, ...categories].join(' ')),
      targets.map(g => g.text).join(' '),
      fold([article.dek, article.excerpt, article.date, article.listLabel].join(' ')),
      fold(prose((article.chunks || article.body || []).join('\n'))),
    ];
    return { article, categories, games: targets, fields };
  });
}

export function searchArchive(index, { query = '', category = '', issue = '' } = {}) {
  const phrase = fold(query);
  const terms = [...new Set(phrase.split(' ').filter(Boolean))];
  const matches = [];
  for (const { article, categories, fields, games } of index) {
    if (issue && String(article.issue ?? 1) !== String(issue)) continue;
    if (category && !categories.includes(category)) continue;
    if (!terms.length && query.trim()) continue;
    const hits = terms.map(term => fields.findIndex(s => s.includes(term)));
    if (hits.includes(-1)) continue;
    const score = hits.reduce((sum, i) => sum + [12, 8, 6, 3, 1][i], 0)
      + (phrase && fields[0].includes(phrase) ? 20 : 0);
    // "Timman Karpov" yalnız o ikilinin oyununa bağlantı vermeli.
    const gameTerms = terms.filter(t => fields[2].includes(t));
    const links = gameTerms.length ? games.filter(g => gameTerms.every(t => g.text.includes(t))) : [];
    matches.push({ article, games: links, score });
  }
  return matches.sort((a, b) => b.score - a.score);
}

export function readFilters(search, categories, issues) {
  const params = new URLSearchParams(search);
  const category = params.get('kose');
  const issue = params.get('sayi');
  return {
    query: (params.get('q') || '').slice(0, 120),
    category: categories.find(c => fold(c) === fold(category)) || '',
    issue: issues.map(String).includes(issue) ? issue : '',
  };
}

export function archiveUrl({ query, category, issue }, search = '') {
  const params = new URLSearchParams(search);
  for (const [key, value] of [['q', query.trim()], ['kose', category], ['sayi', issue]]) {
    if (value) params.set(key, value);
    else params.delete(key);
  }
  return '/' + (params.size ? '?' + params.toString() : '') + '#yazilar';
}
