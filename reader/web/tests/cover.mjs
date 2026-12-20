import { browser, phone, errors } from './setup.mjs';
import { checkCover } from './cover-flow.mjs';
import assert from 'node:assert/strict';

try {
  for (const [width,height] of [[320,568],[390,844],[430,932]]) {
    const page = await phone(width,height,'default');
    await checkCover(page);
    await page.close();
  }
  assert.deepEqual([...errors],[]);
} finally {
  await browser.close();
}
