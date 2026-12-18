// Build the classic base and the two ES-module players into the same CSP-hashed
// script as the reader. The vendor files stay unchanged for the Android app.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { LUCIDE_ICONS } from './public/chesspublica/icons.js';

const dir = fileURLToPath(new URL('./public/chesspublica/', import.meta.url));
const read = file => readFileSync(dir + file, 'utf8');
const theme = 'piece => window.__okurAsset("/chesspublica/pieces/" + piece + ".png")';
function pieces(code) {
  const token = '"/chesspublica/pieces/{piece}.png"';
  if (!code.includes(token)) throw new Error('Missing ChessPublica piece theme');
  return code.replaceAll(token, theme);
}

// Chessboard accepts a function for each piece, including a moving or dragged one.
const base = pieces(read('ChessPublica.all.min.js')).replace(
  /https:\/\/unpkg\.com\/lucide-static@latest\/icons\/([\w-]+)\.svg/g,
  (_, icon) => {
    if (!LUCIDE_ICONS[icon]) throw new Error('Missing icon: ' + icon);
    return LUCIDE_ICONS[icon];
  },
);
const download = `
  const a = document.createElement('a');
  a.download = filename.replace(/[^a-zA-Z0-9.\\u00c0-\\u024f_-]/g, '_');
  a.href = URL.createObjectURL(new Blob([this._rawPGN], {type:'application/x-chess-pgn;charset=utf-8'}));
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
`;
const bundle = await build({
  root: dir,
  configFile: false, publicDir: false, logLevel: 'silent',
  plugins: [{
    name: 'portable-chesspublica',
    resolveId(id) { if (id === 'okur-entry') return dir + 'okur-entry.js'; },
    load(id) {
      if (id === dir + 'okur-entry.js') return `
        import './pgn-player.js';
        import './pgn-study.js';
        import { formatComment } from './helpers.js';
        import { lucideIconUrl } from './icons.js';
        window.__okurChess = { formatComment, lucideIconUrl };
      `;
      if (id === dir + 'helpers.js') return pieces(read('helpers.js'));
      if (id === dir + 'pgn-player.js') {
        const code = pieces(read('pgn-player.js'));
        const patched = code.replace(/window\.location\.assign\('satrancokur:\/\/pgn\?[^;]+;/, download);
        if (code === patched || patched.includes('satrancokur://'))
          throw new Error('Missing browser PGN handler');
        return patched;
      }
    },
  }],
  build: {
    write: false, target: 'chrome105',
    rollupOptions: { input: 'okur-entry', output: { format: 'iife', inlineDynamicImports: true } },
  },
});
const css = JSON.stringify(read('ChessPublica.all.min.css'));
const body = `{
  const style = document.createElement('style');
  style.textContent = ${css};
  document.head.appendChild(style);
}
${base}
;${bundle.output[0].code}
;`;
if (/<\/script/i.test(body) || bundle.output.length !== 1) throw new Error('Unexpected inline content');
process.stdout.write(body);
