// Use only the pinned, same-origin reader. Never load reviewer-provided HTML here.
window.setupReader = function (frame, htmlText) {
  frame.setAttribute('sandbox', 'allow-scripts allow-same-origin');
  frame.referrerPolicy = 'no-referrer';
  frame.title = 'Satranç Okur';
  // With srcdoc, a React hash navigation may resolve against the Studio page.
  const src = URL.createObjectURL(new Blob([htmlText], {type:'text/html;charset=utf-8'}));
  frame.addEventListener('load', () => URL.revokeObjectURL(src), {once:true});
  frame.src = src;
};

window.captureReader = async function (frame) {
  const w = frame.contentWindow, doc = frame.contentDocument;
  if (!doc?.querySelector('.reader') || !w.innerWidth || !w.innerHeight)
    throw Error('Okuyucu henüz hazır değil.');
  await doc.fonts.ready;
  const {innerWidth:width, innerHeight:height, scrollX:x, scrollY:y} = w;
  const folio = doc.querySelector('.folio[data-open="true"]');
  // Continuous reading keeps the cover URL. Attach notes to the actual story.
  const inline = doc.querySelector('.cover-reading#yazi')?.getBoundingClientRect();
  const reading = inline && inline.top < height / 2 && inline.bottom > height / 2;
  const article = folio?.querySelector('.run-title') || (reading ? doc.querySelector('#headline a') : null);
  const route = article?.getAttribute('href') || w.location.hash || '#/';
  const heading = doc.querySelector('dialog[open] h2') || article || doc.querySelector('.opening h1,h1');
  const title = (heading?.innerText || doc.title).trim() + (article && folio ? ' · ' + folio.dataset.leaf + '/' + folio.dataset.pages : '');
  const scale = Math.min(w.devicePixelRatio || 1, 1440 / width, 1920 / height);
  let canvas = document.createElement('canvas');
  canvas.width = Math.floor(width * scale);
  canvas.height = Math.floor(height * scale);
  try {
    // The offline issue embeds its fonts and images. Let the browser lay out
    // the columns itself, including the magazine's transforms and line breaks.
    const copy = doc.documentElement.cloneNode(true);
    copy.querySelectorAll('meta,script,iframe,noscript,link').forEach(el => el.remove());
    copy.querySelectorAll('img').forEach(img => img.loading = 'eager');
    if (y || x) copy.querySelectorAll('.tabs,.snack,.toolbar,.article-nav,.contents-pull:not(.article-nav *)').forEach(el => {
      el.style.translate = x + 'px ' + y + 'px';
    });
    const controls = doc.querySelector('.story-tools');
    if (controls && reading) {
      const normal = inline.top;
      const actual = controls.getBoundingClientRect().top;
      copy.querySelector('.story-tools').style.translate = '0 ' + (actual - normal) + 'px';
    }
    // Serializing a modal loses the top layer and restarts CSS animations.
    const dialog = doc.querySelector('dialog[open]');
    const panel = copy.querySelector('dialog[open]');
    if (dialog && panel) {
      const rect = dialog.getBoundingClientRect();
      const shade = doc.createElement('div');
      Object.assign(shade.style, {position:'absolute', left:x+'px', top:y+'px',
        width:width+'px', height:height+'px', zIndex:'9998',
        background:'#07070999', backdropFilter:'blur(5px)'});
      panel.before(shade);
      Object.assign(panel.style, {position:'absolute', inset:'auto', margin:'0',
        top:(y+rect.top)+'px', left:(x+rect.left)+'px', width:rect.width+'px',
        height:rect.height+'px', zIndex:'9999', animation:'none', transform:'none', transition:'none', overflow:'hidden'});
      const list = dialog.querySelector('.quick-list');
      if (list) {
        const rows = panel.querySelector('.quick-list');
        rows.style.overflow = 'hidden';
        for (const child of rows.children) child.style.translate = '0 ' + -list.scrollTop + 'px';
      }
    }
    const xml = new XMLSerializer().serializeToString(copy);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><foreignObject x="${-x}" y="${-y}" width="${width}" height="${height}" overflow="visible">${xml}</foreignObject></svg>`;
    const img = new Image();
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    await img.decode();
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    // Some browsers disallow reading a canvas with an SVG foreignObject.
    ctx.getImageData(0, 0, 1, 1);
  } catch {
    canvas = await window.html2canvas(doc.documentElement, {
      width, height, windowWidth:width, windowHeight:height, scale,
      x, y, scrollX:x, scrollY:y, logging:false, imageTimeout:3500,
    });
  }
  return {canvas, route, title};
};
