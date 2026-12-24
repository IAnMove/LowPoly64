import { expect } from '@playwright/test';

export const TEST_KEY = 'sk-retrovisor-fictitious-test-only';
export const settingsOf = page => page.locator('#ai-settings');

/** Sets the model of the whole editor in its only dialog, as a person would. With `from: null` the dialog is already on its way. */
export async function setModel(page, { server, url, model, key, trust, remember, from = page.locator('.ai-direct [data-ai-settings]') } = {}) {
  const box = settingsOf(page);
  if (from && !await box.isVisible()) await from.click();
  // The dialog loads when it is first opened, slowly under software rendering.
  await expect(box).toBeVisible({ timeout: 30000 });
  if (server) await box.locator(`[data-server=${server}]`).click();
  if (url) await box.locator('[data-url]').fill(url);
  if (model) await box.locator('[data-model]').fill(model);
  if (trust) await box.locator('[data-trust]').check();
  if (key) await box.locator('[data-key]').fill(key);
  if (remember === false) await box.locator('[data-remember]').uncheck();
  await box.locator('[data-save]').click();
  await expect(box).toHaveCount(0);
}
