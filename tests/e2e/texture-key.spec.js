import { expect, test } from '@playwright/test';
import { settingsOf } from './helpers/ai-settings.js';
import { assertNoPageErrors, bootstrapApp } from './helpers/app.js';

const pixel = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const key = 'sk-old-key-for-the-test-000';

test('the OpenAI key for textures moves to the shared settings and stays out of the page', async ({ page }) => {
  const seen = [];
  await page.route('https://api.openai.com/**', async (route) => {
    const request = route.request();
    const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' };
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    seen.push([new URL(request.url()).pathname, request.headers().authorization]);
    const bad = seen.length === 3;
    return route.fulfill({ status: bad ? 401 : 200, headers, json: bad ? { error: { message: `Incorrect API key provided: ${key}` } } : { data: [{ b64_json: pixel }] } });
  });
  await bootstrapApp(page, '/', { storage: { lp64_openai_key: key } });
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
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('retrovisor.ai.v1')).images)).toBe(key);
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage, 'retrovisor.ai.v1': '' }) + JSON.stringify({ ...sessionStorage }) + document.documentElement.outerHTML)).not.toContain(key);

  await page.evaluate(() => window.openConfigModal());
  const slot = page.locator('#cfg-openai-key-slot'), box = settingsOf(page);
  await expect(slot).toHaveAttribute('data-connected', 'true');
  await slot.locator('[data-ai-settings]').click();
  await box.locator('[data-forget]').click();
  await box.locator('[data-close]').click();
  await expect(slot).toHaveAttribute('data-connected', 'false');
  const missing = () => page.evaluate(async () => {
    const { generateTexture } = await import('/src/modules/texture/texture-generator.js');
    return generateTexture('stone').catch((error) => error.message);
  });
  expect(await missing()).toMatch(/clave de OpenAI|OpenAI key/);
  // Asking without a key opens the same dialog, at the field for pictures.
  await box.locator('[data-pictures]').fill('sk-typed-in-the-box-1');
  await box.locator('[data-pictures]').press('Enter');
  await expect(slot).toHaveAttribute('data-connected', 'true');
  expect(await missing()).toBe(pixel);
  expect(seen.at(-1)[1]).toBe('Bearer sk-typed-in-the-box-1');
  await assertNoPageErrors(page);
});
