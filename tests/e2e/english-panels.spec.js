// The AI and speech panels are written in Spanish and translated while the
// editor is in English. Nothing Spanish may be left, and Spanish stays as it is.
import { expect, test } from '@playwright/test';
import { setModel, TEST_KEY } from './helpers/ai-settings.js';
import { limitSoftwareRendering } from './helpers/scene-rendering.js';

const spanish = /[áéíóúñ¿¡«»]|\b(?:el|la|los|las|una?|que|con|sin|para|del|por|pieza|escena|clave|modelo|dibujo|voz|boca|plano|taller|crear|abrir|guardar|probar|usar|ver)\b/i;

async function open(page, language, address) {
  await limitSoftwareRendering(page);
  // Only the first load: the button of the page changes it afterwards.
  await page.addInitScript(lang => { if (window === window.top) localStorage.getItem('lowpoly64-lang') ?? localStorage.setItem('lowpoly64-lang', lang); }, language);
  await page.goto(address);
}

const texts = panel => panel.evaluate(root => {
  const all = [], walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) if (!walk.currentNode.parentElement.closest('script,style')) all.push(walk.currentNode.data.trim());
  for (const name of ['title', 'placeholder', 'aria-label']) for (const e of root.querySelectorAll(`[${name}]`)) all.push(e.getAttribute(name));
  return all.filter(text => /\p{L}{2}/u.test(text));
});

for (const [name, address, selector, words] of [
  ['AI', '/?studio=ai&provider=deepseek', '#ai-workspace', { en: 'What do you want to build?', es: '¿Qué quieres construir?' }],
  ['speech', '/?studio=speech', '#speech-workspace', { en: '03 / Voice and mouth shapes', es: '03 / Voz y gestos' }],
]) {
  test(`the ${name} panel is all in English, and goes to Spanish and back`, async ({ page }) => {
    test.setTimeout(180_000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await open(page, 'en', address);
    const panel = page.locator(selector);
    await expect(panel).toBeVisible({ timeout: 60_000 });
    await expect(panel).toContainText(words.en, { timeout: 60_000 });
    const left = async () => (await texts(panel)).filter(text => spanish.test(text));
    await expect.poll(left).toEqual([]);
    const values = await panel.evaluate(root => [...root.querySelectorAll('option')].map(option => option.value));

    await page.locator('#lang-toggle').click();
    await expect(panel).toContainText(words.es);
    await expect(panel).not.toContainText(words.en);
    expect((await texts(panel)).filter(text => spanish.test(text)).length).toBeGreaterThan(20);
    // What the panels work with does not depend on the language.
    expect(await panel.evaluate(root => [...root.querySelectorAll('option')].map(option => option.value))).toEqual(values);

    await page.locator('#lang-toggle').click();
    await expect(panel).toContainText(words.en);
    await expect.poll(left).toEqual([]);
    expect(errors).toEqual([]);
  });
}

test('examples fill the request in the language of the page', async ({ page }) => {
  test.setTimeout(180_000);
  await open(page, 'en', '/?studio=ai&provider=deepseek');
  const request = page.locator('#ai-brief');
  // Its button lives in a frame of its own, which needs a key.
  await setModel(page, { server: 'deepseek', key: TEST_KEY });
  const send = page.locator('.ai-key-slot iframe').contentFrame().locator('#send');
  await expect(send).toHaveText('Create scene', { timeout: 30_000 });
  await page.locator('[data-challenges]').click({ timeout: 60_000 });
  await page.getByRole('button', { name: 'Use this challenge' }).click();
  await expect(request).toHaveValue(/teapot shaped like a whale/);
  await expect(send).toHaveText('Create object');
  await page.locator('#lang-toggle').click();
  await expect(send).toHaveText('Crear objeto');
});

test('templates have English names', async ({ page }) => {
  test.setTimeout(180_000);
  await open(page, 'en', '/');
  await expect(page.locator('#template-list')).toContainText('Lighthouse', { timeout: 60_000 });
  expect((await texts(page.locator('#template-list'))).filter(text => spanish.test(text))).toEqual([]);
});
