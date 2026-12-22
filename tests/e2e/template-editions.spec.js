import { test, expect } from '@playwright/test';
import { bootstrapApp, assertNoPageErrors } from './helpers/app.js';

test('a mixed catalog survives search, switching edition, saving and reloading', async ({ page }) => {
  await bootstrapApp(page, '/', { requireEditorModals: false });
  const picker = id => page.locator('[data-template-edition="' + id + '"]');
  const search = page.locator('#template-search');
  const item = page.locator('[data-template-id="palm_tree"]');
  await expect(picker('retro')).toHaveAttribute('aria-pressed', 'true');
  await picker('workshop').click();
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
  await expect(page).toHaveURL(/catalog=workshop/);
  await picker('retro').click();
  await expect(page).not.toHaveURL(/catalog=/);
  await assertNoPageErrors(page);
});

test('the Retro edition builds an animated figure in the look that was picked', async ({ page }) => {
  test.setTimeout(180_000);
  await bootstrapApp(page, '/', { requireEditorModals: false });
  const look = id => page.locator('[data-figure-look="' + id + '"]');
  const scene = () => page.evaluate(() => {
    const state = window.__LOWPOLY64_STATE__;
    return state.userObjects.children.map(group => {
      let triangles = 0, bones = 0;
      group.traverse(node => {
        if (node.isSkinnedMesh) { triangles += node.geometry.index.count / 3; bones += node.skeleton.bones.length; }
      });
      return { id: group.userData.figureId, triangles, bones, clips: group.userData.animationClips.map(clip => clip.name), at: group.position.toArray() };
    });
  });
  const row = id => page.locator('[data-template-id="' + id + '"]');
  await expect(look('ps2')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#template-search').fill('dog');
  await expect(row('dog').locator('img')).toHaveAttribute('src', '/template-thumbnails/retro/dog.webp');
  await look('psx').click();
  await row('dog').click();
  await expect.poll(async () => (await scene()).length, { timeout: 90_000 }).toBe(1);
  await page.locator('#template-search').fill('slime');
  await row('slime').click();
  await expect.poll(async () => (await scene()).length, { timeout: 90_000 }).toBe(2);
  const [dog, slime] = await scene();
  expect(dog.id).toBe('dog');
  expect(dog.triangles).toBeGreaterThan(300);
  expect(dog.triangles).toBeLessThanOrEqual(1000);
  expect(dog.bones).toBeGreaterThan(12);
  for (const { clips } of [dog, slime]) expect(clips).toEqual(expect.arrayContaining(['idle', 'walk', 'run', 'jump', 'attack']));
  expect(Math.hypot(dog.at[0] - slime.at[0], dog.at[2] - slime.at[2])).toBeGreaterThan(2);
  // The first one goes on moving in the picture, and its data stays at rest.
  const living = await page.evaluate(async () => {
    const state = window.__LOWPOLY64_STATE__, [first, second] = state.userObjects.children;
    const read = () => { let text = ''; first.traverse(node => { text += node.quaternion.toArray(); }); return text; };
    const before = read();
    await new Promise(done => setTimeout(done, 600));
    return { still: before === read(), kept: state.livingClips.get(first)?.name, played: state.animationMixer.getRoot() === second };
  });
  expect(living).toEqual({ still: true, kept: 'idle', played: true });
  await page.locator('#scene-undo').click();
  await expect.poll(async () => (await scene()).length).toBe(1);
  await assertNoPageErrors(page);
});
