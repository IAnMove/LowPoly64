import { expect, test } from '@playwright/test';
import { assertNoPageErrors, bootstrapApp } from './helpers/app.js';

const pixel = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const key = 'sk-old-key-for-the-test-000';

test('the OpenAI key for textures leaves the browser storage and never reaches the page', async ({ page }) => {
  const seen = [];
  await page.route('https://api.openai.com/**', async (route) => {
    const request = route.request();
    const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' };
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    seen.push([new URL(request.url()).pathname, request.headers().authorization]);
    const bad = seen.length === 3;
    return route.fulfill({ status: bad ? 401 : 200, headers, json: bad ? { error: { message: `Incorrect API key provided: ${key}` } } : { data: [{ b64_json: pixel }] } });
  });
  await page.addInitScript((value) => {
    if (!sessionStorage.getItem('seeded')) localStorage.setItem('lp64_openai_key', value);
    sessionStorage.setItem('seeded', '1');
  }, key);
  await bootstrapApp(page);
  await expect.poll(() => page.evaluate(() => localStorage.getItem('lp64_openai_key'))).toBe(null);

  const first = await page.evaluate(async () => {
    const { generateTexture, editTile } = await import('/src/modules/texture/texture-generator.js');
    const picture = await generateTexture('stone');
    return [picture, await editTile(picture, 'darker'), await generateTexture('stone').catch((error) => error.message)];
  });
  expect(first.slice(0, 2)).toEqual([pixel, pixel]);
  expect(first[2]).toBe('Incorrect API key provided: sk-…');
  expect(seen).toEqual([
    ['/v1/images/generations', `Bearer ${key}`], ['/v1/images/edits', `Bearer ${key}`], ['/v1/images/generations', `Bearer ${key}`],
  ]);
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }) + document.documentElement.outerHTML)).not.toContain(key);

  await page.evaluate(() => window.openConfigModal());
  const box = page.frameLocator('#cfg-openai-key-slot iframe');
  await box.getByRole('button', { name: /Borrar|Clear/ }).click();
  const missing = () => page.evaluate(async () => {
    const { generateTexture } = await import('/src/modules/texture/texture-generator.js');
    return generateTexture('stone').catch((error) => error.message);
  });
  expect(await missing()).toMatch(/clave de OpenAI|OpenAI key/);
  await box.locator('#key').fill('sk-typed-in-the-box-1');
  await box.locator('#key').press('Enter');
  expect(await missing()).toBe(pixel);
  expect(seen.at(-1)[1]).toBe('Bearer sk-typed-in-the-box-1');
  await assertNoPageErrors(page);
});
