import { test, expect } from '@playwright/test';

test.describe.configure({ timeout: 120000 });

test('documents the workflows and shares language with the editor', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#lang-toggle')).toHaveText('EN 🇺🇸');
  await expect(page.locator('a[href="./help.html"]')).toBeVisible();

  await page.goto('/reference.html');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('#help-lang-toggle')).toHaveText('EN 🇺🇸');
  await expect(page.locator('#object-json')).toContainText('Object JSON');
  await expect(page.locator('#animation-json')).toContainText('Animation JSON');
  await expect(page.locator('#prompts')).toContainText('Full object prompt');
  await expect(page.locator('#object-json-example')).toContainText('"pieces"');
  await expect(page.locator('#animation-json-example')).toContainText('"tracks"');
  await page.screenshot({ path: 'artifacts/help-center/help-en.png', fullPage: true });

  await page.locator('#help-lang-toggle').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  await expect(page.locator('#help-lang-toggle')).toHaveText('ES 🇪🇸');
  await expect(page.locator('#object-json')).toContainText('JSON de objetos');
  await expect(page.locator('#animation-json')).toContainText('JSON de animaciones');
  await expect(page.locator('#prompts')).toContainText('Prompt completo de objeto');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('lowpoly64-lang'))).toBe('es');
  await page.screenshot({ path: 'artifacts/help-center/help-es.png', fullPage: true });

  await page.goto('/');
  await expect(page.locator('#lang-toggle')).toHaveText('ES 🇪🇸');
  await expect(page.locator('a[href="./help.html"]')).toHaveText('AYUDA');

  await page.locator('#lang-toggle').click();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('lowpoly64-lang'))).toBe('en');
  await page.goto('/reference.html');
  await expect(page.locator('#help-lang-toggle')).toHaveText('EN 🇺🇸');
});

test('the localized demo opens the guide in the active language', async ({ page }) => {
  await page.goto('/es/?studio=ai&provider=deepseek&trial=queen&shot=portrait&finish=ps2');
  const help = page.locator('a[data-i18n="help"]');
  await expect(help).toHaveAttribute('href', '/help.html?lang=es');
  const opening = page.waitForEvent('popup');
  await help.click();
  const guide = await opening;
  await expect(guide.locator('html')).toHaveAttribute('lang', 'es');
  await expect(guide.getByRole('heading', { level: 1 })).toHaveText('Guía de Retrovisor');
  await guide.locator('#guide-lang').click();
  await expect(guide.getByRole('heading', { level: 1 })).toHaveText('Retrovisor guide');
  await guide.reload();
  await expect(guide.locator('html')).toHaveAttribute('lang', 'en');
  await guide.close();
  await page.locator('#lang-toggle').click();
  await expect(help).toHaveAttribute('href', '/help.html?lang=en');
});

test('the guide covers every section in both languages and all its links and pictures exist', async ({ page, request }) => {
  await page.goto('/help.html?lang=es#voz');
  await expect(page.locator('#voz h2:visible')).toHaveText('Voz y exportar');
  const found = await page.evaluate(() => ({
    uneven: [...document.querySelectorAll('main section')].filter(section => ['es', 'en'].some(lang => !section.querySelector(`:scope > [lang=${lang}] h2`))).map(section => section.id),
    lost: [...document.querySelectorAll('a[href^="#"]')].map(link => link.hash.slice(1)).filter(id => !document.getElementById(id)),
    files: [...new Set([...document.querySelectorAll('img, video')].flatMap(item => [item.getAttribute('src'), item.getAttribute('poster')]).filter(Boolean))],
  }));
  expect(found.uneven).toEqual([]);
  expect(found.lost).toEqual([]);
  expect(found.files.length).toBeGreaterThan(30);
  for (const file of found.files) expect((await request.get(file)).headers()['content-type'], file).toMatch(/^(image|video)\//);

  await page.setViewportSize({ width: 390, height: 844 });
  for (const lang of ['es', 'en']) {
    await page.goto('/help.html?lang=' + lang);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  }
});

test('the ask box takes a newcomer to the tutorial', async ({ page }) => {
  await page.goto('/es/?studio=ask');
  await page.locator('#ask-panel').getByRole('button', { name: 'Configurar API key' }).click();
  await expect(page.getByRole('link', { name: /Sigue el tutorial/ })).toHaveAttribute('href', '/help.html?lang=es#tutorial');
});
