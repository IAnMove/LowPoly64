import { expect, test } from '@playwright/test';
import { limitSoftwareRendering } from './helpers/scene-rendering.js';

const PLAN = { nombre: 'Kiko', que: 'gato cartero', altura: 0.5, colores: { piel: '#E08A3C' }, cabeza: { forma: 'redonda', orejas: 'gato' }, piernas: { cuantas: 3 }, brazos: { cuantos: 3 } };
const first = page => page.evaluate(() => {
  const list = window.__LOWPOLY64_STATE__.userObjects.children, one = list[0];
  return { objects: list.length, legs: one?.userData.character?.plan.piernas.cuantas, clips: one?.userData.animationClips?.length, at: one?.position.toArray() };
});

async function open(page) {
  await limitSoftwareRendering(page);
  const errors = [], origin = new URL(test.info().project.use.baseURL).origin;
  page.on('pageerror', e => errors.push(e.message));
  await page.route(target => target.origin !== origin, route => route.abort());
  await page.addInitScript(() => localStorage.setItem('lowpoly64-lang', 'es'));
  await page.goto('/?studio=characters', { waitUntil: 'domcontentloaded' });
  const dialog = page.locator('#character-pieces'), shown = name => expect(dialog).toHaveAttribute('data-shown', name, { timeout: 60000 });
  await expect(dialog).toHaveAttribute('data-shown', /./, { timeout: 60000 });
  return { dialog, shown, errors };
}
const settled = dialog => expect(dialog.locator('[data-status]')).toHaveText('', { timeout: 60000 });

test('a pasted plan becomes one animated object that saves, undoes and duplicates', async ({ page }) => {
  test.setTimeout(240000);
  const { dialog, shown, errors } = await open(page), count = what => dialog.locator(`[data-count=${what}]`);
  await dialog.getByText('Pegar o ver la ficha').click();
  await dialog.locator('[data-plan]').fill('No puedo.');
  await dialog.locator('[data-build]').click();
  await expect(dialog.locator('[data-note]')).toContainText('ficha');
  await dialog.locator('[data-plan]').fill('Aquí tienes:\n' + JSON.stringify(PLAN));
  await dialog.locator('[data-build]').click();
  await shown('Kiko');
  await settled(dialog);
  await expect(count('legs').locator('output')).toHaveText('3');
  await count('legs').getByRole('button').last().click();
  await expect(count('legs').locator('output')).toHaveText('4', { timeout: 60000 });
  await settled(dialog);
  await dialog.locator('[data-insert]').click();
  await expect(dialog).toHaveCount(0, { timeout: 120000 });
  expect(await first(page)).toMatchObject({ objects: 1, legs: 4, clips: 16 });

  expect(await page.evaluate(() => {
    const group = window.__LOWPOLY64_STATE__.userObjects.children[0];
    let low = Infinity, high = -Infinity;
    group.traverse(node => { if (node.isSkinnedMesh) { const { position } = node.geometry.attributes; for (let i = 0; i < position.count; i++) { low = Math.min(low, position.getY(i)); high = Math.max(high, position.getY(i)); } } });
    return high - low;
  })).toBeCloseTo(0.5, 1);

  const reopened = await page.evaluate(async () => {
    const scene = await import('/src/modules/viewport/persistence.js'), { userObjects } = window.__LOWPOLY64_STATE__;
    userObjects.children[0].position.set(1, 0, 2);
    const text = scene.sceneText();
    await scene.openSceneText(text);
    return { type: JSON.parse(text).objects[0].type, size: text.length };
  });
  expect(reopened.type).toBe('character');
  expect(reopened.size).toBeLessThan(16e6);
  expect(await first(page)).toEqual({ objects: 1, legs: 4, clips: 16, at: [1, 0, 2] });

  // A selected character opens again and changes in its place.
  await page.evaluate(async () => {
    const { selectMesh } = await import('/src/modules/viewport/selection.js');
    selectMesh(window.__LOWPOLY64_STATE__.userObjects.children[0]);
    window.openCharacterPieces();
  });
  await shown('Kiko');
  await settled(dialog);
  await expect(dialog.locator('[data-insert]')).toHaveText('Cambiar en la escena');
  await count('legs').getByRole('button').first().click();
  await expect(count('legs').locator('output')).toHaveText('3', { timeout: 60000 });
  await settled(dialog);
  await dialog.locator('[data-insert]').click();
  await expect(dialog).toHaveCount(0, { timeout: 120000 });
  expect(await first(page)).toEqual({ objects: 1, legs: 3, clips: 16, at: [1, 0, 2] });
  await page.evaluate(() => window.undo());
  expect((await first(page)).legs).toBe(4);
  await page.evaluate(() => window.redo());
  expect((await first(page)).legs).toBe(3);
  expect(await page.evaluate(async () => {
    const { insertDuplicatedObject } = await import('/src/modules/viewport/actions.js');
    return insertDuplicatedObject(window.__LOWPOLY64_STATE__.userObjects.children[0]).userData.animationClips.length;
  })).toBe(16);
  expect(errors).toEqual([]);
});

test('the studio fits a phone', async ({ page }) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: 390, height: 844 });
  const { dialog, errors } = await open(page);
  expect(await dialog.evaluate(e => e.scrollWidth - e.clientWidth)).toBe(0);
  await dialog.locator('[data-close]').click();
  await expect(dialog).toHaveCount(0);
  expect(errors).toEqual([]);
});
