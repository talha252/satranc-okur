import { chromium } from '@playwright/test';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
export const origin = 'https://appassets.androidplatform.net';
export const root = fileURLToPath(new URL(process.argv.includes('--archive') ? '../build/archive/' : '../dist/', import.meta.url));
export const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ['--disable-dev-shm-usage', '--font-render-hinting=none'],
});
export const errors = new Set();
export async function phone(width = 390, height = 844, mode = 'scroll') {
  const page = await browser.newPage({
    isMobile: true,
    hasTouch: true,
    locale: 'tr-TR',
    viewport: { width, height },
    deviceScaleFactor: 1,
  });
  // Existing scroll and navigation checks exercise continuous reading explicitly.
  if(mode!=='default')await page.addInitScript(value=>{
    if(!localStorage.getItem('svs1.mode'))localStorage.setItem('svs1.mode', JSON.stringify(value));
  },mode);
  page.on('pageerror', (e) => errors.add(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.add(m.text().slice(0, 250));
  });
  page.setDefaultTimeout(6000);
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) {
      errors.add('external ' + url);
      return route.abort();
    }
    const p = decodeURIComponent(url.pathname);
    if (p === '/archive-data/db/export.pgn') return route.fulfill({contentType:'text/plain',body:''});
    if (p === '/reader-catalog.json' && process.env.OKUR_CATALOG)
      return route.fulfill({path: process.env.OKUR_CATALOG, contentType: 'application/json'});
    const asset = path.join(root, route.request().isNavigationRequest() ? 'index.html' : p);
    if (!asset.startsWith(root) || !fs.existsSync(asset)) {
      errors.add('missing ' + p);
      return route.abort();
    }
    return route.fulfill({ path: asset });
  });
  await page.goto(origin);
  await page.waitForSelector('.mast');
  await page.evaluate(() => document.fonts.ready);
  return page;
}
