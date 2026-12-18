// A historical score linked from the cover. Keep the moves separate from the
// author's annotated tournament games. No third-party variations or notes.
export const simul = {
  anchor: 'fischer-garcia-palermo',
  citation: 'https://www.chessgames.com/perl/chessgame?gid=1279196',
  score: 'https://rafaelleitao.com/fischer-x-palermo/',
  chunks: [
    [
      '[Event "Simultane"]',
      '[Site "La Plata"]',
      '[Date "1970.08.20"]',
      '[White "Robert James Fischer"]',
      '[Black "Carlos Garcia Palermo"]',
      '[Result "0-1"]',
      '[View "study"]',
    ].join('\n'),
    '1. e4 e5 2. f4 d5 3. exd5 e4 4. Bb5+ c6 5. dxc6 Nxc6 6. d3 Nf6 7. dxe4 Qa5+ 8. Nc3 Bg4 9. Qd4 Be7 10. Qa4 Qb6 11. h3 O-O-O 12. Bxc6 Nxe4 13. Bd7+ Rxd7 14. Qxd7+ Bxd7 15. Nxe4 Bc6 0-1',
  ],
};
