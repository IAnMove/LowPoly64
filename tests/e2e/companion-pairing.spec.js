import { test, expect } from '@playwright/test';
import { createCompanionServer } from '../../server/agent/companion.js';
import { limitSoftwareRendering } from './helpers/scene-rendering.js';

let companion, port;
test.beforeEach(async ({ page, baseURL }) => {
  companion = createCompanionServer({ port: 0, allowedOrigins: [new URL(baseURL).origin] });
  ({ port } = await companion.listen());
  await page.route(/127\.0\.0\.1:47831\/agent\/(config|pair)$/, route => route.continue({
    url: route.request().url().replace(':47831', ':' + port),
  }));
  await page.addInitScript(() => localStorage.getItem('lowpoly64-lang') ?? localStorage.setItem('lowpoly64-lang', 'es'));
  await limitSoftwareRendering(page);
});
test.afterEach(() => companion.close());

test('the editor connects only after the terminal code and stays paired after reloading', async ({ page }) => {
  await page.goto('/?studio=ai');
  await page.waitForFunction(() => window.__LOWPOLY64_READY__);
  await page.locator('[data-mode=flash]').click();
  await expect(page.locator('.ai-connection')).toContainText('Falta vincular');
  await expect(page.locator('.rv-ask')).toHaveCount(0);
  expect(companion.registry.sessions.size).toBe(0);

  await page.getByRole('button', { name: 'Vincular' }).click();
  const dialog = page.getByRole('dialog', { name: 'Vincula este navegador' });
  await dialog.getByLabel('Código').fill('AAAA-AAAA');
  await dialog.getByRole('button', { name: 'Vincular' }).click();
  await expect(dialog.getByRole('alert')).toContainText('no es válido');
  await dialog.getByLabel('Código').fill(companion.pairing.code.toLowerCase());
  await dialog.getByRole('button', { name: 'Vincular' }).click();
  await expect(dialog).toHaveCount(0);
  await expect.poll(() => companion.registry.sessions.size).toBe(1);

  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-editor-session', /.+/);
});

test('the link printed in the terminal pairs the browser and leaves the address clean', async ({ page }) => {
  await page.goto('/#vincular=' + companion.pairing.code);
  await expect.poll(() => companion.registry.sessions.size, { timeout: 30000 }).toBe(1);
  expect(new URL(page.url()).hash).toBe('');
});
