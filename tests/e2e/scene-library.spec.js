import { expect, test } from '@playwright/test';
import { assertNoPageErrors, bootstrapApp, waitForObjectCount } from './helpers/app.js';

const cube = (page, times = 1) => page.evaluate((count) => {
  for (let i = 0; i < count; i += 1) window.addPrimitive('cube');
}, times);
const ask = (page) => page.locator('.rv-ask');
const library = (page) => page.locator('.rv-scenes');

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('lowpoly64-lang', 'es'));
  await bootstrapApp(page);
});

test('several named scenes live side by side and none replaces another by surprise', async ({ page }) => {
  await cube(page);
  await page.evaluate(() => window.saveScene());
  await expect(page.getByText('Escena guardada: Mi escena')).toBeVisible();

  await page.evaluate(() => window.resetScene());
  await cube(page, 2);
  const saving = page.evaluate(() => window.saveScene());
  await ask(page).getByLabel('Nombre').fill('Castillo');
  await ask(page).getByRole('button', { name: 'Guardar' }).click();
  await saving;

  await page.evaluate(() => window.openScenes());
  await expect(library(page).getByText('Castillo · guardada')).toBeVisible();
  await expect(library(page).locator('li[aria-current]')).toContainText('2 objetos');
  await library(page).getByRole('button', { name: 'Abrir Mi escena' }).click();
  await expect(library(page)).toHaveCount(0);
  await waitForObjectCount(page, 1);

  // Unsaved changes: it asks first, and the replaced work can be recovered.
  await cube(page, 3);
  await page.evaluate(() => window.openScenes());
  await library(page).getByRole('button', { name: 'Abrir Castillo' }).click();
  await ask(page).getByRole('button', { name: 'Cancelar' }).click();
  await waitForObjectCount(page, 4);
  await library(page).getByRole('button', { name: 'Abrir Castillo' }).click();
  await ask(page).getByRole('button', { name: 'Cambiar de escena' }).click();
  await waitForObjectCount(page, 2);
  await page.evaluate(() => window.openScenes());
  await library(page).getByRole('button', { name: 'Recuperar Mi escena' }).click();
  await waitForObjectCount(page, 4);

  await page.evaluate(() => window.openScenes());
  await library(page).getByRole('button', { name: 'Borrar Castillo' }).click();
  await ask(page).getByRole('button', { name: 'Borrar' }).click();
  await expect(library(page).getByRole('button', { name: 'Abrir Castillo' })).toHaveCount(0);
  await assertNoPageErrors(page);
});

test('work that was never saved survives closing the tab', async ({ page, context }) => {
  await cube(page, 3);
  await expect.poll(() => page.evaluate(async () => {
    const { listCards } = await import('/src/modules/scenes/scene-library.js');
    return (await listCards()).map((card) => [card.draft, card.objects]);
  }), { timeout: 20000 }).toEqual([[true, 3]]);

  // Another tab does not offer the work of a tab that is still open.
  const second = await context.newPage();
  await second.addInitScript(() => localStorage.setItem('lowpoly64-lang', 'es'));
  await bootstrapApp(second);
  await second.waitForTimeout(1500);
  await expect(second.locator('.rv-recover')).toHaveCount(0);

  await page.close();
  await second.reload();
  const notice = second.locator('.rv-recover');
  await expect(notice).toContainText('3 objetos');
  await notice.getByRole('button', { name: 'Recuperar' }).click();
  await waitForObjectCount(second, 3);
  await expect(notice).toHaveCount(0);
});

test('selecting is not a change, and importing a scene file asks before replacing work', async ({ page }) => {
  await cube(page);
  await page.evaluate(() => window.saveScene());
  const clean = await page.evaluate(async () => {
    const { mayReplaceScene } = await import('/src/modules/scenes/open-scene.js');
    const { deselectAll } = await import('/src/modules/viewport/selection.js');
    deselectAll();
    return mayReplaceScene();
  });
  expect(clean).toBe(true);
  await expect(ask(page)).toHaveCount(0);

  await cube(page);
  const file = { name: 'otra.json', mimeType: 'application/json', buffer: Buffer.from('{"version":2,"objects":[]}') };
  await page.setInputFiles('input[onchange="importSceneJSON(event)"]', file);
  await ask(page).getByRole('button', { name: 'Cancelar' }).click();
  await waitForObjectCount(page, 2);
  await page.setInputFiles('input[onchange="importSceneJSON(event)"]', file);
  await ask(page).getByRole('button', { name: 'Cambiar de escena' }).click();
  await waitForObjectCount(page, 0);
});
