import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH,
  args: ['--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'],
});
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 790 }, offline: true });
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on('pageerror', (e) => {
    console.log(e.message);
    errors.push(e.message);
  });
  await page.goto(pathToFileURL(resolve('artifacts/Retrovisor-Taller.html')).href);
  let moving = 0;
  for (const [button, folder] of [
    ['deep', 'workshop-deepseek-r1'],
    ['qwen', 'workshop-qwen3'],
  ]) {
    await page.locator('#' + button).click();
    for (let i = 0; i < 8; i++) {
      await page.locator('nav button').nth(i).click();
      await page.locator('#canvas').waitFor({ state: 'visible' });
      if (i === 0) await page.screenshot({ path: 'artifacts/' + folder + '/galeria.png', fullPage: true });
      if (await page.locator('#motion').isVisible()) {
        moving++;
        await page.locator('#motion').click();
        assert.match(await page.locator('#motion').innerText(), /Reproducir/);
        await page.locator('#motion').click();
      }
      await page.mouse.move(315, 220);
      await page.mouse.down();
      await page.mouse.move(393, 250, { steps: 3 });
      await page.mouse.up();
      await page.locator('#reset').click();
      for (const id of ['glb', 'recipe', 'svg']) {
        const action = page.waitForEvent('download');
        await page.locator('#' + id).click();
        const download = await action;
        assert.deepEqual(
          await readFile(await download.path()),
          await readFile('artifacts/' + folder + '/' + download.suggestedFilename()),
        );
      }
    }
  }
  assert.equal(moving, 16);
  assert.deepEqual(errors, []);
  console.log('16 views, 16 motions, 48 identical downloads');
} finally {
  await browser.close();
}
