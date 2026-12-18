const credit = {
  name: 'Ana Schaigorodsky · Chess Database (2016)',
  url: 'https://doi.org/10.6084/m9.figshare.4276523',
  license: 'CC BY 4.0',
  license_url: 'https://creativecommons.org/licenses/by/4.0/',
};
const changes = 'Mainline only. Headers and notation normalized. Comments, clock data and variations removed.';
const criteria = { player:'Doğan', opponent:'Test', event:'İzmir Açık', year:'1993', eco:'B17' };
const notation = '1. e4 c6 2. d4 d5 3. Nc3 dxe4 4. Nxe4 Nd7 5. Nf3 Ngf6 1-0';
function item(id) {
  return { id, white:'Doğan, Deniz', black:'Test, Ada', event:criteria.event, site:'İzmir',
    year:1993, date:'1993.??.??', round:String(id), eco:'B17', result:'1-0', source:credit.name };
}
function game(id) {
  const g = item(id);
  // The second row carries illegal SAN. It must never open a playable board.
  const line = id === 2 ? '1. e4 Qxh1 1-0' : notation;
  const tags = { Event:g.event, Site:g.site, Date:g.date, Round:g.round, White:g.white,
    Black:g.black, Result:g.result, ECO:g.eco, Source:g.source, SourceURL:credit.url,
    License:credit.license_url, Changes:changes };
  const header = Object.entries(tags).map(([k,v]) => '[' + k + ' "' + v + '"]').join('\n');
  return { ...g, source_url:credit.url, license:credit.license, license_url:credit.license_url,
    pgn:header + '\n\n' + line + '\n' };
}

export {credit, changes, criteria, item, game};
