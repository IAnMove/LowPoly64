import { expect, test } from '@playwright/test';

const READY = { timeout: 90000 };
const CARD = { name: 'Zoquete', what: 'Calcetín <b>raro</b>', say: '¡Hola! Busco pareja.', voice: 'high', pace: 60, head: { shape: 'tall', size: [80, 120, 80], color: '#3355AA', fabric: 'knit' }, mouth: { at: 36, size: 'medium', smile: 0.4 }, eyes: { count: 2, size: 26, mood: 'happy', pupil: 40 } };
const open = async (page, url = '/', lang = 'es') => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && /shader|THREE|WebGL/i.test(m.text())) errors.push(m.text()); });
  await page.addInitScript(value => localStorage.setItem('lowpoly64-lang', value), lang);
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__LOWPOLY64_READY__);
  return errors;
};
// How many different colours the canvas shows: an empty view has one.
const colours = page => page.locator('#puppet-studio canvas').evaluate(async canvas => {
  await new Promise(requestAnimationFrame);
  const copy = document.createElement('canvas'), g = copy.getContext('2d');
  copy.width = copy.height = 48;
  g.drawImage(canvas, 0, 0, 48, 48);
  const { data } = g.getImageData(0, 0, 48, 48), seen = new Set();
  for (let i = 0; i < data.length; i += 4) seen.add([data[i] >> 4, data[i + 1] >> 4, data[i + 2] >> 4].join());
  return seen.size;
});

// Small enough for a computer that draws without a graphics card.
test.use({ viewport: { width: 760, height: 520 } });

test('the cast opens from the sidebar and one puppet comes forward', async ({ page }) => {
  test.setTimeout(150000);
  const errors = await open(page);
  await page.locator('#btn-puppet-studio').evaluate(b => b.click());
  const studio = page.locator('#puppet-studio');
  await expect(studio).toHaveAttribute('data-shown', 'all', READY);
  await expect(studio.locator('[data-cast] button')).toHaveCount(7);
  await expect(studio.locator('[data-cards] button')).toHaveCount(25);
  expect(await colours(page)).toBeGreaterThan(20);
  await studio.locator('[data-puppet=manuela]').click();
  await expect(studio).toHaveAttribute('data-shown', 'manuela', READY);
  await studio.locator('[data-close]').click();
  await expect(studio).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('a puppet talks, turns and is saved as a picture and a video', async ({ page }) => {
  test.setTimeout(180000);
  const errors = await open(page, '/?studio=puppets&puppet=radio', 'en');
  const studio = page.locator('#puppet-studio');
  await expect(studio).toHaveAttribute('data-shown', 'radio', READY);
  await studio.locator('[data-talk]').click();
  await expect(studio.locator('[data-says]')).toContainText('This is Radio Yesterday');
  await studio.locator('[data-talk]').click();
  await expect(studio.locator('[data-says]')).toHaveText('');
  await studio.locator('[data-behind]').click();
  await expect(studio.locator('[data-behind]')).toHaveAttribute('aria-pressed', 'true');
  const picture = page.waitForEvent('download', { timeout: 60000 });
  await studio.locator('[data-image]').click();
  expect((await picture).suggestedFilename()).toBe('puppet-dona-onda.png');
  const video = page.waitForEvent('download', { timeout: 60000 });
  await studio.locator('[data-video]').click();
  await expect(studio.locator('[data-video]')).toContainText('Stop');
  await page.waitForTimeout(1500);
  await studio.locator('[data-video]').click();
  expect((await video).suggestedFilename()).toMatch(/^puppet-dona-onda\.(mp4|webm)$/);
  expect(errors).toEqual([]);
});

test('a pasted card becomes a puppet that stays in this browser until deleted', async ({ page }) => {
  test.setTimeout(180000);
  await page.setViewportSize({ width: 390, height: 844 });
  const errors = await open(page, '/?studio=puppets&puppet=volcan');
  const studio = page.locator('#puppet-studio'), box = studio.locator('[data-card]');
  await expect(studio).toHaveAttribute('data-shown', 'volcan', READY);
  expect(await studio.evaluate(d => d.scrollWidth - d.clientWidth)).toBeLessThanOrEqual(0);
  await studio.locator('summary').click();
  await box.fill('No sé hacer marionetas.');
  await studio.locator('[data-build]').click();
  await expect(studio.locator('[data-note]')).toContainText('No veo una ficha');
  await box.fill('Aquí la tienes:\n```json\n' + JSON.stringify(CARD) + '\n```');
  await studio.locator('[data-build]').click();
  await expect(studio).toHaveAttribute('data-shown', 'own-1', READY);
  await expect(studio.locator('[data-own] button')).toHaveText(['Calcetín <b>raro</b>']);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(studio).toHaveAttribute('data-shown', 'volcan', READY);
  await studio.locator('[data-puppet=own-1]').click();
  await expect(studio).toHaveAttribute('data-shown', 'own-1', READY);
  await studio.locator('[data-forget]').click();
  await expect(studio.locator('[data-mine]')).toBeHidden();
  await expect(studio).toHaveAttribute('data-shown', 'all', READY);
  expect(errors).toEqual([]);
});

test('a sentence goes to the model of the local profile and its card is built', async ({ page }) => {
  test.setTimeout(150000);
  const sent = [];
  await page.route('**/__retrovisor_device/generate', route => { sent.push(route.request().postDataJSON()); return route.fulfill({ json: { value: CARD } }); });
  await page.addInitScript(() => {
    const profile = btoa(JSON.stringify({ endpoint: 'http://127.0.0.1:9/v1', model: 'test-model', ticket: 'a'.repeat(64), reasoning: 'default', maxTokens: 8192 }));
    new MutationObserver((_, watch) => {
      if (!document.head) return;
      watch.disconnect();
      document.querySelector('meta[name=retrovisor-device]')?.remove();
      document.head.append(Object.assign(document.createElement('meta'), { name: 'retrovisor-device', content: profile }));
    }).observe(document, { childList: true, subtree: true });
  });
  const errors = await open(page, '/?studio=puppets&puppet=volcan');
  const studio = page.locator('#puppet-studio'), create = studio.locator('[data-create]');
  await expect(studio).toHaveAttribute('data-shown', 'volcan', READY);
  await expect(studio.locator('[data-link]')).toContainText('Modelo: test-model');
  await expect(create).toBeDisabled();
  await studio.locator('[data-idea]').fill('un calcetín sin pareja');
  await create.click();
  await expect(studio).toHaveAttribute('data-shown', 'own-1', READY);
  // First the takes on the request, and here the model gives none; then the puppet.
  expect(sent).toHaveLength(2);
  expect(sent[0].brief).toBe('The request: un calcetín sin pareja\nIt says "un": if it is a person, it is a man or a boy in all the strings.');
  expect(sent[1].brief).toBe('The puppet to build: un calcetín sin pareja');
  expect(sent[1].instructions).toContain('in Spanish');
  expect(errors).toEqual([]);
});
