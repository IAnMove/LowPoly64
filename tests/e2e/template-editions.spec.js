import { test, expect } from '@playwright/test';
import { bootstrapApp, assertNoPageErrors } from './helpers/app.js';

test('a mixed catalog survives search, switching edition, saving and reloading', async ({ page }) => {
  await bootstrapApp(page, '/', { requireEditorModals: false });
  const picker = id => page.locator('[data-template-edition="' + id + '"]');
  const search = page.locator('#template-search');
  const item = page.locator('[data-template-id="palm_tree"]');
  await expect(picker('workshop')).toHaveAttribute('aria-pressed', 'true');
  await search.fill('palm_tree');
  await expect(item.locator('img')).toHaveAttribute('src', '/template-thumbnails/palm_tree.webp');
  await item.click();
  await picker('studio').click();
  await expect(search).toHaveValue('palm_tree');
  await expect(picker('studio')).toBeFocused();
  await expect(item.locator('img')).toHaveAttribute('src', '/template-thumbnails/studio/palm_tree.webp');
  await item.click();
  const result = await page.evaluate(async () => {
    const { serializeScene, deserializeScene } = await import('/src/modules/viewport/persistence.js');
    const { getTemplateRegistry } = await import('/src/modules/viewport/template-registry.js');
    const state = window.__LOWPOLY64_STATE__;
    const summarize = () => state.userObjects.children.filter(g => g.userData.templateId === 'palm_tree').map(g => {
      const meshes = [];
      g.traverse(n => { if (n.isMesh) meshes.push(n.geometry.getAttribute('position').count); });
      return { edition: g.userData.templateEdition, meshes, at: g.position.toArray() };
    });
    state.selectedMesh.position.x = 5;
    const before = summarize();
    await deserializeScene(JSON.parse(JSON.stringify(serializeScene())));
    const expected = ['workshop', 'studio'].map(id => getTemplateRegistry(id).find(t => t.id === 'palm_tree').pieces.length);
    return { before, after: summarize(), expected };
  });
  expect(result.before.map(g => g.edition)).toEqual(['workshop', 'studio']);
  expect(result.before.map(g => g.meshes.length)).toEqual(result.expected);
  expect(result.before[0].meshes).not.toEqual(result.before[1].meshes);
  expect(result.after).toEqual(result.before);
  await page.reload();
  await expect(picker('studio')).toHaveAttribute('aria-pressed', 'true');
  await picker('workshop').click();
  await expect(page).not.toHaveURL(/catalog=studio/);
  await assertNoPageErrors(page);
});
