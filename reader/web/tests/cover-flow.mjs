import { expect } from '@playwright/test';
import assert from 'node:assert/strict';

// Exercise the same gestures in the Android web build and offline HTML.
// Do not seed svs1.mode here. A clean profile must start in continuous mode.
export async function checkCover(page) {
  const cdp = await page.context().newCDPSession(page);
  const home = page.url();
  const settings = page.locator('.cover .mast-tools .aa');
  const sheet = page.locator('dialog.quick-contents');
  const rows = sheet.locator('a.quick-row');
  const guide = page.locator('dialog.reader-guide');
  const back = async () => assert.equal(await page.evaluate(() => window.svsBack()), true);
  const heading = label => expect(sheet.locator('.quick-title h2')).toHaveText(label);
  const nav = page.locator('.article-nav');
  const position = (n, total = 9) => expect(nav.locator('.contents-pull')).toHaveText(n + ' / ' + total);
  async function drawer(side) {
    await expect(sheet).toHaveAttribute('data-side',side);
    await expect(sheet.locator('.contents-grip')).toHaveCount(0);
    await expect.poll(() => sheet.evaluate((el, edge) => {
      const rect=el.getBoundingClientRect();
      return rect.top === 0 && Math.abs(rect.height-innerHeight)<2 &&
        Math.abs(edge==='left' ? rect.left : innerWidth-rect.right)<1;
    },side)).toBe(true);
  }
  async function dismiss(side) {
    const {width,height}=page.viewportSize();
    const direction = side==='left' ? -1 : 1;
    const move = (type,ratio) => cdp.send('Input.dispatchTouchEvent',{
      type, touchPoints:ratio == null ? [] : [{x:width*ratio,y:height*.42}]
    });
    await move('touchStart',.5-direction*.22);
    for(let step=1;step<=8;step++)
      await move('touchMove',.5+direction*(step*.055-.22));
    await move('touchEnd');
    await expect(sheet).toBeHidden();
  }
  const fits = async () => {
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 &&
      [...document.querySelectorAll('dialog[open]')].every(e => e.scrollWidth <= e.clientWidth + 1)));
  };
  async function swipe(dx, dy = 0, cancel = false) {
    // Avoid interactive article links, the puzzle board and fixed controls.
    const { x, y } = await page.evaluate(delta => {
      const x = Math.round(innerWidth * (delta < 0 ? .79 : .21));
      for (const ratio of [.42, .37, .48, .54, .31, .62]) {
        const y = Math.round(innerHeight * ratio);
        const el = document.elementFromPoint(x, y);
        if (el?.closest('.cover-image')) return {x, y};
        if (el?.closest('.cover,.reading') && !el.closest('a,button,input,pgn-study,table,video,dialog')) return {x,y};
      }
      throw Error('No exposed reading surface');
    }, dx);
    const {width} = page.viewportSize();
    const dispatch = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', {type, touchPoints});
    await dispatch('touchStart', [{x, y}]);
    for (let i=1; i<=8; ++i)
      await dispatch('touchMove', [{x: x + dx * width * i / 8, y: y + dy * i / 8}]);
    await dispatch(cancel ? 'touchCancel' : 'touchEnd', []);
  }
  try {
    await expect(page.locator('.reader')).toHaveAttribute('data-mode','scroll');
    await expect(page.locator('.cover')).toBeInViewport();
    await expect(page.locator('.cover img').first()).toBeInViewport();
    await expect(page.locator('.pal-action,dialog[open]')).toHaveCount(0);
    await expect(settings).toBeInViewport();
    await expect(nav).toBeHidden();
    await expect(settings).toContainText('Ayarlar');
    await fits();
    await page.locator('.cover .guide-link').tap();
    await expect(guide).toBeVisible();
    await guide.getByRole('button',{name:'Ayarları aç'}).tap();
    await expect(guide).toBeHidden();
    await expect(page.locator('dialog.settings')).toBeVisible();
    await back();
    await expect(page.locator('.cover .guide-link')).toHaveCount(0);
    await expect(page.locator('body')).not.toHaveCSS('overflow','hidden');
    await settings.tap();
    await page.locator('dialog.settings').getByRole('button',{name:/Kısa rehber/i}).tap();
    await expect(guide).toBeVisible();
    await fits();
    await back();
    await expect(guide).toBeHidden();
    if (await page.locator('dialog.settings').isVisible()) await back();

    await swipe(-.55, 0, true);
    await expect(sheet).toBeHidden();
    await expect(settings).toBeInViewport();
    await swipe(.55, -3);
    await heading('İçindekiler');
    await drawer('left');
    const first = await page.locator('#headline a').getAttribute('href');
    const all = await rows.evaluateAll(links => links.slice(0,9).map(a => a.getAttribute('href')));
    assert.equal(all.length, 9);
    assert.equal(all[0], first);
    await dismiss('left');
    await expect(page).toHaveURL(home);

    await swipe(-.55, 4);
    await page.waitForFunction(() => Math.abs(document.querySelector('#yazi').getBoundingClientRect().top) < 12);
    await expect(nav).toBeInViewport();
    await position(1);
    await expect(nav.locator('button').first()).toBeDisabled();
    await expect(page).toHaveURL(home);
    await expect(sheet).toBeHidden();
    await swipe(-.57);
    await heading('Diğer yazılar');
    await drawer('right');
    await dismiss('right');
    await expect(page).toHaveURL(home);
    await swipe(-.57);
    await heading('Diğer yazılar');
    await expect(rows).toHaveCount(8);
    assert.deepEqual(await rows.evaluateAll(links => links.map(a => a.getAttribute('href'))), all.slice(1));
    await fits();
    await rows.first().tap();
    await expect(page).toHaveURL(new URL(all[1], home).href);
    await expect(sheet).toBeHidden();
    await expect(page.locator('.opening h1')).toBeVisible();
    await position(2);
    await expect(page.locator('.toolbar .article-settings')).toContainText('Ayarlar');
    await expect(page.locator('.toolbar .article-settings')).toBeInViewport();
    await fits();
    await page.locator('.toolbar .story-switch').tap();
    await heading('Diğer yazılar');
    await back();
    await expect(sheet).toBeHidden();
    await swipe(.52);
    await heading('İçindekiler');
    await expect(sheet.locator('a.quick-row[aria-current="page"]')).toHaveAttribute('href', all[1]);
    await back();
    await expect(sheet).toBeHidden();
    await swipe(-.52);
    await heading('Diğer yazılar');
    await expect(rows).toHaveCount(8);
    assert.deepEqual(await rows.evaluateAll(links => links.map(a => a.getAttribute('href'))),
      all.filter(href => href !== all[1]));
    await sheet.getByRole('button', {name:'İçindekiler'}).tap();
    await heading('İçindekiler');
    await drawer('left');
    await expect(sheet.locator('a.quick-row[aria-current="page"]')).toHaveAttribute('href', all[1]);
    await back();
    await expect(sheet).toBeHidden();

    await nav.getByRole('link',{name:/Sonraki yazı/}).tap();
    await expect(page).toHaveURL(new URL(all[2],home).href);
    await position(3);
    await nav.getByRole('link',{name:/Önceki yazı/}).tap();
    await expect(page).toHaveURL(new URL(all[1],home).href);
    await position(2);
    await nav.locator('.contents-pull').tap();
    await drawer('left');
    await rows.nth(8).tap();
    await position(9);
    await expect(nav.getByRole('button',{name:'Sonraki yazı'})).toBeDisabled();
    await nav.locator('.contents-pull').tap();
    await rows.nth(9).tap();
    await position(1,13);
    await nav.getByRole('link',{name:/Sonraki bölüm/}).tap();
    await position(2,13);

    // An upward drag with slight horizontal drift must scroll the article.
    await page.goto(home);
    await expect(settings).toBeInViewport();
    await swipe(.06, -140);
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(30);
    // A fling can outlive this test. In the standalone file the next hash
    // navigation reuses the document and the first tap would stop the fling.
    await page.evaluate(() => new Promise(resolve => {
      let y=scrollY, stable=0;
      function frame() {
        stable=scrollY===y ? stable+1 : 0;
        y=scrollY;
        if(stable>=5) resolve(); else requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    }));
    await expect(sheet).toBeHidden();
    await expect(page).toHaveURL(home);
    console.log(page.viewportSize().width + 'px • cover, guide, both swipe directions, picker and vertical scroll passed.');
  } finally {
    await cdp.detach();
  }
}
