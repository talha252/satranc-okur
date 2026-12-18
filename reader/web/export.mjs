// Single-file browser build. This mode never reads a private update feed or an Android package.
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { parseArgs } from 'node:util';
import { execFileSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const { values: { out, video, poster } } = parseArgs({
  options: { out: {type:'string', default:'build/Satranc-Okur-Web.html'}, video:{type:'string'}, poster:{type:'string'} }
});
const output = resolve(out);
if (!out.endsWith('.html') || (poster && !video)) throw Error('Use --out file.html [--video file.mp4 [--poster cover.jpg]]');
const read = name => readFileSync(name,'utf8');
const data = (path, mime) => 'data:' + mime + ';base64,' + readFileSync(path).toString('base64');
const dir = fileURLToPath(new URL('.', import.meta.url));
const movie = [];
if (video) {
  const bytes = readFileSync(video);
  if (!bytes.length || bytes.toString('ascii',4,8)!=='ftyp') throw Error('Expected an MP4 container');
  movie.push('<script type="application/octet-stream" id="okur-film">'+bytes.toString('base64')+'</script>');
  if (poster) {
    if (readFileSync(poster).readUInt16BE(0)!==0xffd8) throw Error('Expected a JPEG poster');
    movie.push('<script type="application/octet-stream" id="okur-poster">'+data(poster,'image/jpeg')+'</script>');
  }
}
process.chdir(dir);
const card = '../../media/palavan/Tokatliyan.jpg';
const assets = {};
for(const folder of ['images','chesspublica/pieces']) {
  for(const file of readdirSync('public/'+folder).sort()) {
    if (!/\.(jpg|png)$/i.test(file) || file==='selim-palavan.jpg') continue;
    const key = '/'+folder+'/'+file;
    assets[key] = data('public'+key,file.endsWith('.png')?'image/png':'image/jpeg');
  }
}
assets['/images/Tokatliyan.jpg'] = data(card,'image/jpeg');
const cardNote = 'Tokatlıyan Oteli · Tarihsiz kartpostal · Kamu malı · Wikimedia Commons';
const raw = file => 'export default '+JSON.stringify(file)+';';
const pkg = await build({
  mode:'portable', envFile:false, publicDir:'public', logLevel:'error',
  plugins:[{
    name:'offline-reader', enforce:'pre',
    load(id){
      // Omit the portrait and its preview from the browser edition.
      if(id.endsWith('/src/content/selim-palavan.md?raw')) {
        const source = read('src/content/selim-palavan.md');
        if(!source.startsWith('![Prof.') || !source.split('\n')[0].includes('selim-palavan.jpg')) throw Error('Check cover credit');
        return raw('![Tokatlıyan Oteli](images/Tokatliyan.jpg "'+cardNote+'")\n'+source.slice(source.indexOf('\n')));
      }
      if(id.endsWith('/src/notices.txt?raw')) {
        const notices=read('src/notices.txt').split('Özel oyun arşivi ·')[0]
          .replace('Android okuyucusu','web okuyucusu')
          .replace(/selim-palavan\.jpg\r?\n[^\n]*/,cardNote+'\nhttps://commons.wikimedia.org/wiki/File:Tokatliyan.jpg');
        return raw(notices);
      }
      if(id.endsWith('/src/data/image-meta.json')){
        const meta=JSON.parse(read(id));
        delete meta['images/selim-palavan.jpg'];
        return JSON.stringify(meta);
      }
      // Android-only network modules are not compiled into the offline reader.
      if(/\/src\/(Archive|DatabaseSearch|Updates)\.tsx$/.test(id)) return `
        const none=()=>null;
        export {none as default, none as Updates, none as SyncIcon, none as DatabaseBoard, none as ArchiveList, none as useArticleGames};
      `;
    }
  }],
  build:{
    write:false, cssCodeSplit:false, modulePreload:false, target:'chrome105',
    rollupOptions:{input:resolve('src/main.tsx'),output:{format:'iife',inlineDynamicImports:true}},
  },
});
const chunks = pkg.output.filter(o=>o.type==='chunk');
if(chunks.length!==1 || pkg.output.some(o=>o.type==='asset'&&!o.fileName.endsWith('.css')))
  throw Error('Single-file bundle expected');
const chess = execFileSync(process.execPath,['portable-chess.mjs'],{encoding:'utf8', maxBuffer:4e6});
const code = [
  'window.__okurAsset=(function(assets){return function(path){const key="/"+path.replace(/^\\//,"");'+
  'if(!Object.hasOwn(assets,key))throw Error("Missing reader asset: "+key);return assets[key]}})('+JSON.stringify(assets)+');',
  chess, chunks[0].code
].join('\n;\n').replace(/\r\n?/g,'\n').replace(/<\/script/gi,'<\\/script');
for (const text of ['satrancokur://','/archive-data/','reader-status.json','reader-catalog.json','Tailscale','.ts.net','page-turn?haptic=']) {
  if(code.includes(text)) throw Error('Unexpected native service in browser build: '+text);
}
const fonts = new Map();
function inlineCss(css) {
  return css.replace(/url\((['"]?)([^"')]+)\1\)/g, (_,q,url) => {
    if (url.startsWith('data:') || url.startsWith('#')) return _;
    if(!/^(?:\.\/|\/(?:fonts\/)?)[\w.-]+\.(woff2|svg)$/.test(url)) throw Error('Unexpected asset '+url);
    const path = url.startsWith('/') ? 'public'+url : 'public/type/'+url.slice(2);
    if(!fonts.has(path)) fonts.set(path,data(path,url.endsWith('svg')?'image/svg+xml':'font/woff2'));
    return 'url("'+fonts.get(path)+'")';
  });
}
const css = inlineCss([read('public/type/fonts.css'),...pkg.output.filter(o=>o.type==='asset').map(o=>o.source),read('src/portable.css')].join('\n'));
const hash = createHash('sha256').update(code).digest('base64');
const html=`<!doctype html>
<html lang="tr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'sha256-${hash}'; style-src 'unsafe-inline'; font-src data:; img-src data: blob:; media-src blob:; connect-src 'none'; base-uri 'none'; form-action 'none'">
<meta name="theme-color" content="#111314">
<title>Satranç Okur · Sayı 01</title>
<style>${css}</style>
</head>
<body>
<noscript>Bu dosyayı JavaScript’i destekleyen bir tarayıcıda açın.</noscript>
<div id="root"></div>
${movie.join('\n')}
<script>${code}</script>
</body></html>`;
mkdirSync(dirname(output),{recursive:true});
writeFileSync(output,html);
console.log(output,Buffer.byteLength(html),'bytes',video?'with embedded movie':'puzzle edition');
