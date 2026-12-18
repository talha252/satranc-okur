import { browser, phone, errors } from './setup.mjs';
try {
  const page = await phone();
  const snap = async (name) => {
    await page.waitForTimeout(350);
    await page.screenshot({ path: '/tmp/svs-' + name + '.png' });
  };
  await snap('cover');
  await page.locator('.cta').tap();
  await snap('article');
  await page.locator('.toolbar .aa').tap();
  await snap('dialog');
  await page.getByLabel('Kapat').tap();
  await page.getByLabel('Geri', { exact: true }).tap();
  await page.getByText('Oyunlar', { exact: true }).first().tap();
  await snap('games');
  console.log('Games', await page.locator('.game-row').count());
  await page.locator('.query input').fill('Aronian');
  await page.locator('.game-row a').first().tap();
  await page.waitForTimeout(600);
  await snap('board');
  console.log(await page.locator('[data-cp]').getAttribute('data-cp'));
} finally {
  console.log([...errors]);
  await browser.close();
}
