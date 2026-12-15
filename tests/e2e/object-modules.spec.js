import { test, expect } from '@playwright/test';
import { COMPONENTS } from '../../src/modules/objects/object-components.js';

test('component browser previews, cancels, attaches and undoes additions without editing the scene', async ({
  page,
}, testInfo) => {
  test.setTimeout(240_000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => localStorage.setItem('lowpoly64-lang', 'es'));
  await page.context().grantPermissions(['clipboard-write', 'clipboard-read']);
  await page.goto('/');
  await page.waitForFunction(() => window.__LOWPOLY64_READY__);
  await page.locator('#btn-object-studio').click();
  const dialog = page.locator('#object-studio');
  const get = (selector) => dialog.locator(selector);
  const draft = () => get('#os-json').inputValue();
  const browse = () => get('[data-library]').click();
  const apply = () => get('[data-apply]').click();
  await get('[data-example="camper"]').click();
  const original = await draft();
  await expect(get('[data-views] button')).toHaveCount(4);
  await browse();
  await expect(get('[data-component] img')).toHaveCount(Object.keys(COMPONENTS).length);
  await expect
    .poll(() => get('[data-component] img').evaluateAll((imgs) => imgs.every((img) => img.naturalWidth > 0)))
    .toBe(true);
  await get('[data-collection]').selectOption('aether');
  await expect(get('[data-component]:visible')).toHaveCount(4);
  await get('[data-component="lotus"]').click();
  await get('[data-target]').selectOption('pack');
  await get('[data-library-colors]').selectOption('deco');
  await get('[data-scale]').selectOption('0.5');
  await dialog.screenshot({path:testInfo.outputPath('motifs.png')});
  await apply();
  const added=JSON.parse(await draft()).parts.at(-1);
  expect(added).toMatchObject({use:'lotus',style:'deco',attach:{to:'pack',face:'front'}});
  await get('[data-undo]').click();
  expect(await draft()).toBe(original);
  await browse();
  await expect(get('[data-component]:visible')).toHaveCount(Object.keys(COMPONENTS).length);
  await get('[data-component="handle"]').click();
  await get('[data-target]').selectOption('pack');
  await get('[data-face]').selectOption('top');
  expect(await draft()).toBe(original);
  await expect(get('[data-add]')).toBeHidden();
  await expect(get('[data-stats]')).toContainText('48 piezas');
  await dialog.screenshot({ path: testInfo.outputPath('library.png') });
  await apply();
  const modified = JSON.parse(await draft());
  expect(modified.parts.at(-1)).toMatchObject({ use: 'handle', attach: { to: 'pack', face: 'top' } });
  await get('[data-correction]').click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain('axle (272)');
  await get('[data-include]').check();
  await get('#os-brief').fill('Mantén el asa');
  await get('[data-prompt]').click();
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toContain(JSON.stringify(modified));
  await get('[data-undo]').click();
  expect(await draft()).toBe(original);
  await browse();
  await get('[data-component="hook"]').click();
  await page.keyboard.press('Escape');
  await expect(get('[data-library]')).toBeVisible();
  expect(await draft()).toBe(original);
  await browse();
  await get('[data-target]').selectOption('');
  await expect(get('[data-face]')).toBeDisabled();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await apply();
  expect(JSON.parse(await draft()).parts).toEqual(COMPONENTS.hook.parts);
  await get('[data-undo]').click();
  expect(await draft()).toBe(original);
  expect(await page.evaluate(() => window.__LOWPOLY64_STATE__.userObjects.children.length)).toBe(0);
  expect(errors).toEqual([]);
});

test('new examples stay within budget and hidden details are exposed by attachments', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/');
  await page.waitForFunction(() => window.__LOWPOLY64_READY__);
  const { reports, inside, exposed, gap } = await page.evaluate(async () => {
    const { MODULAR_EXAMPLES } = await import('/src/modules/objects/modular-examples.js');
    const { buildObject, inspectObject, disposeObject } = await import(
      '/src/modules/objects/object-review.js'
    );
    const review = (recipe) => {
      const group = buildObject(recipe);
      try {
        return inspectObject(group);
      } finally {
        disposeObject(group);
      }
    };
    const { SHAPE_EXAMPLES } = await import('/src/modules/objects/shape-examples.js');
    const reports = Object.values({ ...MODULAR_EXAMPLES, ...SHAPE_EXAMPLES }).map(review);
    const recipe = {
      name: 'device',
      parts: [
        { name: 'case', shape: 'box', size: [3, 2, 2], rotation: [0, 0, 23] },
        { name: 'indicator', use: 'lamp' },
      ],
    };
    const inside = review(recipe);
    recipe.parts[1].attach = { to: 'case', face: 'front' };
    const pot = structuredClone(MODULAR_EXAMPLES.bonsai);
    Object.assign(
      pot.parts.find((p) => p.name === 'seal'),
      { at: [0, -0.068, 0.791], rotation: [0, 0, 0] },
    );
    return { reports, inside, exposed: review(recipe), gap: review(pot) };
  });
  for (const report of reports) {
    expect(report.issues).toEqual([]);
    expect(report.triangles).toBeLessThanOrEqual(800);
    expect(report.layout.reduce((sum, p) => sum + p.pieces, 0)).toBe(report.pieces);
    expect(report.layout.reduce((sum, p) => sum + p.triangles, 0)).toBe(report.triangles);
  }
  expect(inside.issues.find((i) => i.id === 'enclosed').pairs).toEqual([
    ['indicator__rim', 'case'],
    ['indicator__glass', 'case'],
  ]);
  expect(exposed.issues).toEqual([]);
  expect(gap.issues.find((i) => i.id === 'disconnected').parts).toEqual(['seal']);
});
