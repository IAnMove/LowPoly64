import { expect, test } from '@playwright/test';
import { assertNoPageErrors, bootstrapApp } from './helpers/app.js';

const snapshot = (page) => page.evaluate(() => {
  const { scene, userObjects } = window.__LOWPOLY64_STATE__;
  scene.updateMatrixWorld(true);
  const rows = [];
  userObjects.traverse((node) => {
    if (node === userObjects) return;
    rows.push([
      node.userData.name, node.parent === userObjects ? 'ROOT' : node.parent.userData.name,
      ...node.matrixWorld.elements.map((value) => Math.round(value * 1e3) / 1e3 + 0),
    ].join(' '));
  });
  return rows.sort();
});

const history = (page, action) => page.evaluate((name) => window[name](), action);

async function selectAll(page, names) {
  await page.evaluate(async (wanted) => {
    const { deselectAll, toggleMultiSelect } = await import('/src/modules/viewport/selection.js');
    const found = [];
    window.__LOWPOLY64_STATE__.userObjects.traverse((node) => { if (wanted.includes(node.userData.name)) found.push(node); });
    deselectAll();
    found.forEach((node) => toggleMultiSelect(node));
  }, names);
}

async function addNamed(page) {
  await page.evaluate(() => {
    const { userObjects } = window.__LOWPOLY64_STATE__;
    [['cube', 'A', -2], ['sphere', 'B', 2], ['cone', 'C', 5]].forEach(([type, name, x]) => {
      window.addPrimitive(type);
      const mesh = userObjects.children.at(-1);
      mesh.userData.name = name;
      mesh.position.set(x, 1, 0);
    });
  });
}

test.beforeEach(async ({ page }) => {
  await bootstrapApp(page);
  await addNamed(page);
});

test('undo restores a moved group and the original parent of a nested piece', async ({ page }) => {
  await selectAll(page, ['A', 'B']);
  await history(page, 'groupSelected');
  await page.evaluate(() => {
    const { selectedMesh } = window.__LOWPOLY64_STATE__;
    selectedMesh.position.set(5, 0, 1);
    selectedMesh.rotation.y = 0.7;
    selectedMesh.userData.name = 'SET';
  });
  const grouped = await snapshot(page);
  await history(page, 'ungroupSelected');
  const loose = await snapshot(page);
  await history(page, 'undo');
  expect(await snapshot(page)).toEqual(grouped);
  await history(page, 'redo');
  expect(await snapshot(page)).toEqual(loose);
  await history(page, 'undo');

  await selectAll(page, ['A', 'C']);
  await history(page, 'groupSelected');
  await history(page, 'undo');
  expect(await snapshot(page)).toEqual(grouped);
});

test('clearing the scene can be undone', async ({ page }) => {
  const before = await snapshot(page);
  await page.locator('button[onclick="resetScene()"]').click();
  expect(await snapshot(page)).toEqual([]);
  await page.keyboard.press('Control+z');
  expect(await snapshot(page)).toEqual(before);
  await page.keyboard.press('Control+Shift+z');
  expect(await snapshot(page)).toEqual([]);
});

test('dragging several objects finishes cleanly', async ({ page }) => {
  await selectAll(page, ['A', 'B']);
  const before = await snapshot(page);
  const [x, y] = await page.evaluate(() => {
    const { camera, multiSelectProxy, renderer, scene } = window.__LOWPOLY64_STATE__;
    scene.updateMatrixWorld(true);
    const point = multiSelectProxy.position.clone().project(camera);
    const box = renderer.domElement.getBoundingClientRect();
    return [box.left + (point.x + 1) * box.width / 2, box.top + (1 - point.y) * box.height / 2];
  });
  await page.mouse.move(x, y);
  await page.waitForTimeout(100);
  await page.mouse.down();
  await page.mouse.move(x + 60, y - 20, { steps: 6 });
  await page.mouse.up();
  expect(await snapshot(page)).not.toEqual(before);
  expect(await page.evaluate(() => window.__LOWPOLY64_STATE__.transformControls.axis)).toBeNull();
  await history(page, 'undo');
  expect(await snapshot(page)).toEqual(before);
  await assertNoPageErrors(page);
});

test('selection keeps a lamp lit and Space activates a focused button', async ({ page }) => {
  const intensity = await page.evaluate(async () => {
    const { deselectAll, selectMesh } = await import('/src/modules/viewport/selection.js');
    const mesh = window.__LOWPOLY64_STATE__.userObjects.children[0];
    deselectAll();
    mesh.material.emissive.set('#ff8800');
    mesh.material.emissiveIntensity = 0.71;
    selectMesh(mesh);
    deselectAll();
    return mesh.material.emissiveIntensity;
  });
  expect(intensity).toBe(0.71);

  const focus = page.locator('#scene-focus');
  await page.locator('#scene-frame').focus();
  await page.keyboard.press('Tab');
  await expect(focus).toBeFocused();
  const pressed = await focus.getAttribute('aria-pressed');
  await page.keyboard.press('Space');
  await expect(focus).not.toHaveAttribute('aria-pressed', pressed);

  await focus.click();
  await expect(focus).toHaveAttribute('aria-pressed', pressed);
  await page.keyboard.press('Space');
  await expect(focus).toHaveAttribute('aria-pressed', pressed);
});

test('a large scene saves and opens, and loading starts a new history', async ({ page }) => {
  page.on('dialog', (dialog) => dialog.accept());
  const result = await page.evaluate(async () => {
    const { userObjects } = window.__LOWPOLY64_STATE__;
    const { getHistoryStatus } = await import('/src/modules/shared/undo.js');
    const { openFromLibrary, saveScene, sceneIsClean } = await import('/src/modules/scenes/open-scene.js');
    for (let index = userObjects.children.length; index < 401; index += 1) window.addPrimitive('cube');
    await saveScene();
    window.resetScene();
    sceneIsClean();
    await openFromLibrary('main');
    return [userObjects.children.length, getHistoryStatus().canUndo];
  });
  expect(result).toEqual([401, false]);
});
