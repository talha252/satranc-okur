// Capture three live reader views with the same assets that ship inside the APK.
import { browser, origin, root } from './setup.mjs';
import path from 'node:path';
import fs from 'node:fs';
try {
  const page = await browser.newPage({
    viewport: { width: 1266, height: 904 },
    deviceScaleFactor: 1.5,
    locale: 'tr-TR',
  });
  const paths = ['/', '/ilk-sayi-ilk-hamle/', '/oyun/aronian-degismeli-caro-kann-dersi/oyun-2-izle/'];
  const preview =
    '<!doctype html><html lang="tr"><meta charset="utf-8"><style>body {display:flex;gap:18px;align-items:center;justify-content:center;margin:0;height:100vh;background:#282c2f}iframe {border:0;border-radius:22px;background:#111314;box-shadow:0 8px 24px #0003,0 0 0 1px #56595b}</style>' +
    paths
      .map((p, i) => '<iframe name="reader' + i + '" src="' + p + '" width="390" height="844"></iframe>')
      .join('');
  await page.route('**/*', (r) => {
    const url = new URL(r.request().url());
    if (url.origin !== origin) return r.abort();
    if (url.pathname === '/preview') return r.fulfill({ body: preview, contentType: 'text/html' });
    const asset = path.join(
      root,
      r.request().isNavigationRequest() ? 'index.html' : decodeURIComponent(url.pathname),
    );
    return asset.startsWith(root) && fs.existsSync(asset) ? r.fulfill({ path: asset }) : r.abort();
  });
  await page.goto(origin + '/preview');
  const article = page.frame({ name: 'reader1' });
  const board = page.frame({ name: 'reader2' });
  await article.locator('.toolbar .aa').click();
  await article.locator('button.paper').click();
  await article.locator('[aria-label="Kapat"]').click();
  await article.locator('.toolbar .mark').click();
  await board.locator('pgn-study.cp-ready .pgn-move[data-ply="6"]').click();
  await board.locator('.board-wrap .square-d3 img[data-piece="wB"]').first().waitFor();
  await page.waitForTimeout(1600);
  await page.screenshot({ path: process.argv[2] || 'Satranc-Okur-Preview.png' });
} finally {
  await browser.close();
}
