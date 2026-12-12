import { test, expect } from '@playwright/test';
import fs from 'node:fs/promises';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OBJECT_EXAMPLES } from '../../src/modules/objects/object-examples.js';
import { compileObject } from '../../src/modules/objects/object-design.js';

test.beforeEach(async ({ page }) => {
  test.setTimeout(180000);
  await page.addInitScript(() => localStorage.setItem('lowpoly64-lang', 'es'));
  await page.context().grantPermissions(['clipboard-write', 'clipboard-read']);
  await page.goto('/');
  await page.waitForFunction(() => window.__LOWPOLY64_READY__);
  await page.locator('#btn-object-studio').click();
  await expect(page.locator('#object-studio [data-add]')).toBeEnabled({ timeout: 30000 });
});

test('pick a real mesh, pass its owner to ChatGPT, orbit and export the clean GLB without touching the scene', async ({
  page,
}) => {
  const get = (selector) => page.locator('#object-studio ' + selector);
  await get('[data-example="camera"]').click();
  const canvas = get('[data-hero]');
  await get('[data-views] button').nth(1).click();
  const shot = () => canvas.evaluate((c) => c.toDataURL());
  const before = await shot();
  await canvas.click();
  const chosen = await get('[data-pick]').inputValue();
  expect(chosen).not.toBe('');
  expect(OBJECT_EXAMPLES.camera.parts.map((p) => p.name)).toContain(chosen);
  await expect(get('[data-info]')).toContainText('△');
  await get('[data-include]').check();
  await get('[data-prompt]').click();
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toContain('Pieza seleccionada ' + chosen);
  await get('[data-library]').click();
  await expect(get('[data-target]')).toHaveValue(chosen);
  await get('[data-cancel]').click();
  expect(await shot()).toBe(before);
  const box = await canvas.boundingBox();
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.73, box.y + box.height * 0.62, { steps: 5 });
  await page.mouse.up();
  expect(await shot()).not.toBe(before);
  await expect(get('[data-pick]')).toHaveValue('');
  const turned = await shot();
  await get('[data-zoom]').first().click();
  expect(await shot()).not.toBe(turned);
  await get('[data-pick]').selectOption('case');
  const pending = page.waitForEvent('download');
  await get('[data-glb]').click();
  const download = await pending;
  expect(download.suggestedFilename()).toMatch(/\.glb$/);
  const bytes = await fs.readFile(await download.path());
  const { scene } = await new GLTFLoader().parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    '',
  );
  let triangles = 0;
  scene.traverse((node) => {
    if (!node.isMesh) return;
    triangles += (node.geometry.index?.count ?? node.geometry.attributes.position.count) / 3;
    expect(node.material.emissive?.getHex() ?? 0).toBe(0);
  });
  const expected = compileObject(OBJECT_EXAMPLES.camera).layout.reduce((t, p) => t + p.triangles, 0);
  expect(triangles).toBe(expected);
  expect(await page.evaluate(() => window.__LOWPOLY64_STATE__.userObjects.children.length)).toBe(0);
});

test('a pasted partial reply revises only its source draft, supports undo and rejects stale replies', async ({
  page,
}) => {
  const get = (selector) => page.locator('#object-studio ' + selector);
  const input = get('#os-json');
  await get('[data-example="guitar"]').click();
  const prior = await input.inputValue();
  await get('[data-include]').check();
  await get('[data-prompt]').click();
  const clipboard = () => page.evaluate(() => navigator.clipboard.readText());
  await expect.poll(clipboard).toMatch(/preview_[a-f0-9]{8}/);
  const base = (await clipboard()).match(/preview_[a-f0-9]{8}/)[0];
  const patch = JSON.stringify({ base, recipe: { palette: { body: '#883322' } }, remove: ['guard'] });
  await input.fill(patch);
  await get('[data-preview]').click();
  const result = JSON.parse(await input.inputValue());
  expect(result.parts).toEqual(OBJECT_EXAMPLES.guitar.parts.filter((p) => p.name !== 'guard'));
  expect(result.palette).toEqual({ ...OBJECT_EXAMPLES.guitar.palette, body: '#883322' });
  await get('[data-undo]').click();
  expect(await input.inputValue()).toEqual(prior);
  await get('[data-example="camera"]').click();
  await input.fill(patch);
  await get('[data-preview]').click();
  await expect(get('[data-error]')).toContainText('otra versión');
  await expect(get('[data-add]')).toBeDisabled();
  await get('[data-restore]').click();
  expect(JSON.parse(await input.inputValue())).toEqual(OBJECT_EXAMPLES.camera);
});

test('local modules can be placed on a particular copy with surface contact, orientation and scale', async ({
  page,
}) => {
  const get = (selector) => page.locator('#object-studio ' + selector);
  const recipe = {
    name: 'kit',
    modules: [{ name: 'button', parts: [{ name: 'top', shape: 'box', size: [0.6, 0.6, 0.2] }] }],
    parts: [{ name: 'box', shape: 'box', size: [2, 2, 2], at: [1.1, 0, 0], mirror: 'x' }],
  };
  await get('#os-json').fill(JSON.stringify(recipe));
  await get('[data-preview]').click();
  await get('[data-library]').click();
  await get('[data-local="button"]').click();
  await get('[data-copy]').selectOption('1');
  await get('[data-face]').selectOption('right');
  await get('[data-orient]').check();
  await get('[data-surface]').check();
  await get('[data-align]').selectOption('1,1');
  await get('[data-scale]').selectOption('0.5');
  await get('[data-apply]').click();
  const after = JSON.parse(await get('#os-json').inputValue());
  expect(after.parts.at(-1)).toMatchObject({
    use: 'button',
    attach: { to: 'box', face: 'right', copy: 1, surface: true, align: [1, 1] },
    size: [0.3, 0.3, 0.1],
    rotation: [0, 90, 0],
  });
  expect(compileObject(after).layout.at(-1).center).toEqual([2.15, 0.85, 0.85]);
  await get('[data-undo]').click();
  expect(JSON.parse(await get('#os-json').inputValue())).toEqual(recipe);
});
