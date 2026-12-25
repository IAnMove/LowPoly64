import { test, expect } from '@playwright/test';
import { bootstrapApp, assertNoPageErrors } from './helpers/app.js';

test.describe.configure({ timeout: 180000 });
test.beforeEach(async ({ page }) => {
  await bootstrapApp(page, '/', { requireEditorModals: false });
  await page.evaluate(async () => (await import('/src/modules/shared/i18n.js')).setLang('es'));
});

test('play a console template, switch consoles and restore both editable groups in one undo', async ({
  page,
}, info) => {
  const count = () => page.evaluate(() => window.__LOWPOLY64_STATE__.userObjects.children.length);
  const initial = await count();
  await page.locator('[data-console-template=n64]').click();
  const view = page.locator('#console-templates');
  await expect(view.locator('h2').first()).toHaveText('Isla Bellota');
  await expect(view.locator('[data-actor] option:checked')).toHaveText('Pipa');
  await expect(view.locator('[data-pickup]')).toHaveCount(5);
  await view.locator('canvas').press('Space');
  await expect(view.locator('.rv-surface')).toHaveAttribute('data-motion', 'jump');
  await view.locator('[data-retro]').click();
  await expect(view.locator('canvas')).toHaveAttribute('width', '512');
  for (const button of await view.locator('[data-pickup]').all()) {
    if (await button.isHidden()) continue;
    await button.click();
    await expect(button).toBeHidden({ timeout: 25000 });
  }
  await expect(view.locator('output')).toHaveText('5 / 5');
  await view.locator('[data-reset]').click();
  await expect(view.locator('output')).toHaveText('0 / 5');
  await view.locator('[data-system=ps1]').click();
  await expect(view.locator('canvas')).toHaveAttribute('width', '480');
  await view.locator('[data-variant]').selectOption('snow');
  await view.locator('[data-actor]').selectOption('1');
  await expect(view.locator('[data-actor] option:checked')).toHaveText('Delta');
  expect(await count()).toBe(initial);
  const download = page.waitForEvent('download');
  await view.locator('[data-glb]').click();
  expect((await download).suggestedFilename()).toBe('retrovisor-ps1.glb');
  await view.locator('[data-install]').click();
  await expect(view).toHaveCount(0);
  await expect(page.locator('#object-list-count')).toHaveText('(' + (initial + 2) + ')');
  await page.screenshot({ path: info.outputPath('snow-editor.png') });
  const result = await page.evaluate(async () => {
    const { serializeScene, deserializeScene } = await import('/src/modules/viewport/persistence.js');
    const { undo, redo } = await import('/src/modules/shared/undo.js');
    const { importObjectFromJSON } = await import('/src/modules/viewport/json-import.js');
    const children = window.__LOWPOLY64_STATE__.userObjects.children;
    function read() {
      const [stage, actor] = children.slice(-2);
      const material = stage.getObjectByName('NIEVE')?.children[0].material;
      return [
        stage.userData.name,
        material?.type,
        material?.vertexColors,
        actor.userData.castRecipe?.name,
        actor.userData.animationClips?.length,
      ];
    }
    const before = read();
    undo();
    const undone = children.length;
    redo();
    const after = read();
    await deserializeScene(serializeScene());
    const reopened = read();
    const bad = await importObjectFromJSON('{"format":"retrovisor-console","console":"x"}');
    const invalidCount = children.length;
    const imported = await importObjectFromJSON(
      '{"format":"retrovisor-console","console":"n64","variant":"autumn","cast":{"jacket":"blue"}}',
    );
    const [stage, actor] = children.slice(-2);
    return {
      before,
      undone,
      after,
      reopened,
      bad,
      invalidCount,
      imported,
      second: [
        !!stage.getObjectByName('CALABAZAS'),
        actor.userData.castRecipe?.base,
        actor.userData.castRecipe?.jacket,
        actor.position.x - stage.position.x,
      ],
    };
  });
  expect(result.before).toEqual(['Andén 07', 'MeshBasicMaterial', true, 'Delta', 16]);
  expect(result.after).toEqual(result.before);
  expect(result.reopened).toEqual(result.before);
  expect(result.undone).toBe(initial);
  expect(result.bad.success).toBe(false);
  expect(result.invalidCount).toBe(initial + 2);
  expect(result.imported.success).toBe(true);
  expect(result.second).toEqual([true, 'pipa', 'blue', 0]);
  await assertNoPageErrors(page);
});

test('paste a model response, transfer to the character studio and preview custom clothing without editing the scene', async ({
  page,
}, info) => {
  await page.locator('[data-console-template=ps1]').click();
  const view = page.locator('#console-templates'),
    studio = page.locator('#cast-studio');
  await view.locator('[data-paste]').click();
  await view.locator('[data-sample]').click();
  await view.locator('[data-offline]').click();
  await expect(view.locator('[data-json]')).toHaveValue(/"variant": "snow"/);
  await expect(view.locator('[data-json]')).toHaveValue(/"jacket": "green"/);
  await view
    .locator('[data-json]')
    .fill('{"format":"retrovisor-console","console":"n64","cast":{"hat":"invalid"}}');
  await view.locator('[data-apply]').click();
  await expect(view.locator('[role=alert]')).toContainText('hat');
  await view
    .locator('[data-json]')
    .fill(
      '```json\n{"format":"retrovisor-console","console":"n64","variant":"autumn","cast":{"base":"mora","hat":"acorn"}}\n```',
    );
  await view.locator('[data-apply]').click();
  await expect(view.locator('[data-variant]')).toHaveValue('autumn');
  await view.locator('[data-edit]').click();
  await expect(studio.locator('[data-key=hat]')).toHaveValue('acorn', { timeout: 20000 });
  await studio.locator('[data-key=jacket]').selectOption('pink');
  await studio.locator('[data-consoles]').click();
  await expect(view).toBeVisible({ timeout: 20000 });
  await expect(view.locator('[data-actor] option:checked')).toContainText('Mora');
  await page.setViewportSize({ width: 390, height: 820 });
  await view.locator('[data-system=ps1]').click();
  await expect(view.locator('[data-actor] option:checked')).toContainText('Mora');
  expect(await view.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await page.screenshot({ path: info.outputPath('phone.png') });
  await view.locator('[data-close]').click();
  await expect(studio.locator('[data-key=jacket]')).toHaveValue('pink');
  await assertNoPageErrors(page);
});

test('guided console generation uses the saved Ollama and keeps explicit choices', async ({ page }, info) => {
  await page.evaluate(() =>
    localStorage.setItem('retrovisor.agent.ollama.v1', JSON.stringify({ model: 'small', baseUrl: '192.168.1.7' })),
  );
  await page.route('**/agent/config', (r) =>
    r.fulfill({ json: { assistantUrl: 'http://127.0.0.1:47831/assistant' } }),
  );
  await page.route('**/assistant/design', async (r) => {
    const body = r.request().postDataJSON();
    expect(body).toMatchObject({ kind: 'cast', model: 'small', baseUrl: 'http://192.168.1.7:11434' });
    expect(body.brief).toContain('base pipa');
    await r.fulfill({ json: { kind: 'cast', plan: { base: 'pipa', jacket: 'orange', eyes: 'sleepy' } } });
  });
  await page.locator('[data-console-template=n64]').click();
  const view = page.locator('#console-templates');
  await view.locator('[data-paste]').click();
  await view.locator('[data-sample]').click();
  await view.locator('[data-generate]').click();
  const json = view.locator('[data-json]');
  await expect(json).toHaveValue(/"eyes": "sleepy"/);
  expect(JSON.parse(await json.inputValue())).toMatchObject({
    variant: 'autumn',
    cast: { base: 'pipa', hair: 'braids', eyes: 'sleepy', jacket: 'blue' },
  });
  await page.screenshot({ path: info.outputPath('ai-console.png') });
  await view.locator('[data-apply]').click();
  await expect(view.locator('[data-variant]')).toHaveValue('autumn');
  await page.keyboard.press('Escape');
  await expect(view).toHaveCount(0);
  await assertNoPageErrors(page);
});

test('a console opens again after the browser closes its window', async ({ page }) => {
  const view = page.locator('#console-templates');
  await page.locator('[data-console-template=n64]').click();
  await view.evaluate(dialog => dialog.close());
  await expect(view).toHaveCount(0);
  await page.locator('[data-console-template=ps1]').click();
  await expect(view.locator('h2').first()).toHaveText('Andén 07');
  await assertNoPageErrors(page);
});
