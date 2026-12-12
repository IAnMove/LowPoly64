import { expect, test } from '@playwright/test';
import { OBJECT_EXAMPLES } from '../../src/modules/objects/object-examples.js';
import { SHAPES } from '../../src/modules/objects/object-schema.js';

test('all object shapes match the requested dimensions and out-of-range stacks cannot enter the scene', async ({ page }) => {
  test.setTimeout(90000);
  await page.goto('/');
  await page.waitForFunction(() => window.__LOWPOLY64_READY__);
  const report = await page.evaluate(async shapes => {
    const { buildObject, disposeObject, inspectObject } = await import('/src/modules/objects/object-review.js');
    const { importObjectFromJSON } = await import('/src/modules/viewport/json-import.js');
    const part = { name: 'test', at: [3, 5, 1], size: [2, 3, 4], shape: 'box' };
    const dimensions = {};
    for (const shape of shapes) {
      const piece = { ...part, shape };
      if (shape === 'lathe') piece.profile = [[0, 0], [1, 0.4], [0, 1]];
      const group = buildObject({ name: shape, parts: [piece] });
      dimensions[shape] = inspectObject(group).size;
      disposeObject(group);
    }
    const stack = { ...part, at: [0, -500, 0], repeat: { count: 12, step: [0, 100, 0] } };
    const invalid = await importObjectFromJSON(JSON.stringify({ name: 'stack', parts: [stack] }));
    return { dimensions, invalid, count: window.__LOWPOLY64_STATE__.userObjects.children.length };
  }, SHAPES);
  for (const shape of SHAPES) expect(report.dimensions[shape], shape).toEqual([2, 3, 4]);
  expect(report.invalid.success).toBe(false);
  expect(report.invalid.error).toContain('/parts');
  expect(report.count).toBe(0);
});

test('object studio previews, revises, validates and inserts a single editable group', async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => localStorage.setItem('lowpoly64-lang', 'es'));
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__LOWPOLY64_READY__);
  await page.context().grantPermissions(['clipboard-write', 'clipboard-read']);
  await page.locator('#btn-object-studio').click();
  const dialog = page.locator('#object-studio');
  const add = dialog.locator('[data-add]');
  await expect(add).toBeEnabled({ timeout: 20000 });
  await expect(dialog.locator('[data-stats]')).toContainText('34');
  await expect(dialog.locator('[data-issues]')).toBeEmpty();
  await expect(dialog.locator('[data-hero]')).toBeVisible();
  await dialog.locator('#os-brief').fill('Una radio de viaje con asa y dos mandos');
  await dialog.locator('[data-prompt]').click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('Una radio de viaje');
  await dialog.screenshot({ path: testInfo.outputPath('studio.png') });
  await dialog.locator('[data-views] button').last().click();
  await expect(dialog.locator('[data-views] button').last()).toHaveAttribute('aria-pressed', 'true');
  await dialog.locator('[data-example="stool"]').click();
  await expect(dialog.locator('[data-stats]')).toContainText('8 ');
  await dialog.locator('[data-example="lantern"]').click();
  await expect(dialog.locator('[data-stats]')).toContainText('11 ');
  await expect(dialog.locator('[data-issues]')).toBeEmpty();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await page.setViewportSize({ width: 1440, height: 960 });
  const input = dialog.locator('#os-json');
  await input.fill('{"name":"broken","parts":[{"shape":"cube"}]}');
  await dialog.locator('[data-preview]').click();
  await expect(add).toBeDisabled();
  await expect(dialog.locator('[data-error]')).toContainText('/parts/0');
  await dialog.locator('[data-correction]').click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('/parts/0');
  await input.fill('```json\n' + JSON.stringify(OBJECT_EXAMPLES.lantern) + '\n```');
  await dialog.locator('[data-preview]').click();
  await expect(add).toBeEnabled();
  await dialog.locator('[aria-label="body"]').evaluate(el => {
    el.value = '#887766';
    el.dispatchEvent(new Event('change'));
  });
  expect(JSON.parse(await input.inputValue()).palette.body).toBe('#887766');
  await dialog.locator('[data-example="radio"]').click();
  await dialog.locator('[data-restore]').click();
  expect(JSON.parse(await input.inputValue()).palette.body).toBe('#887766');
  expect(await page.evaluate(() => window.__LOWPOLY64_STATE__.userObjects.children.length)).toBe(0);
  await add.click();
  await expect(dialog).toHaveCount(0);
  expect(await page.evaluate(() => window.__LOWPOLY64_STATE__.selectedMesh.children.length)).toBe(11);
  await page.keyboard.press('Control+z');
  expect(await page.evaluate(() => window.__LOWPOLY64_STATE__.userObjects.children.length)).toBe(0);
  expect(errors).toEqual([]);
});

test('pasted object recipes and legacy geometry survive JSON round trip', async ({ page }) => {
  test.setTimeout(90000);
  await page.goto('/');
  await page.waitForFunction(() => window.__LOWPOLY64_READY__);
  const report = await page.evaluate(async recipes => {
    const { importObjectFromJSON } = await import('/src/modules/viewport/json-import.js');
    const { serializeGroupAsImportJSON } = await import('/src/modules/viewport/persistence.js');
    const { inspectObject } = await import('/src/modules/objects/object-review.js');
    const state = window.__LOWPOLY64_STATE__;
    const results = [];
    for (const recipe of recipes) {
      const first = await importObjectFromJSON(JSON.stringify(recipe));
      if (!first.success) throw new Error(first.error);
      const before = inspectObject(state.selectedMesh);
      const data = serializeGroupAsImportJSON(state.selectedMesh);
      const second = await importObjectFromJSON(JSON.stringify(data));
      if (!second.success) throw new Error(second.error);
      results.push({ before, after: inspectObject(state.selectedMesh) });
    }
    return results;
  }, Object.values(OBJECT_EXAMPLES));
  for (const { before, after } of report) {
    expect(after.triangles).toBe(before.triangles);
    expect(after.pieces).toBe(before.pieces);
    expect(after.colors).toEqual(before.colors);
    after.size.forEach((value, i) => expect(value).toBeCloseTo(before.size[i], 2));
  }
});
