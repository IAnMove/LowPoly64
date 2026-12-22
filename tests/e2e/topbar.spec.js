import { expect, test } from '@playwright/test';
import { assertNoPageErrors, bootstrapApp } from './helpers/app.js';

test('on a phone the top bar takes one row and the menu holds the rest', async ({ page }) => {
  await bootstrapApp(page, '/', { storage: { 'lowpoly64-lang': 'es' } });
  await page.setViewportSize({ width: 390, height: 844 });
  const bar = page.locator('#editor-topbar');
  expect((await bar.boundingBox()).height).toBeLessThanOrEqual(56);
  for (const name of ['GUARDAR', 'ABRIR']) await expect(bar.getByRole('button', { name })).toBeInViewport({ ratio: 1 });

  const menu = page.locator('#topbar-menu');
  await expect(menu).toBeHidden();
  await page.locator('#topbar-more').click();
  await expect(menu.getByRole('button', { name: 'VACIAR' })).toBeInViewport({ ratio: 1 });
  await assertNoPageErrors(page);
});
