import { test, expect } from '@playwright/test';
import { bootstrapApp, assertNoPageErrors } from './helpers/app.js';

test.describe.configure({ timeout: 120000 });
test.beforeEach(async ({ page }) => {
  await bootstrapApp(page, '/', { requireEditorModals: false });
  await page.evaluate(async () => (await import('/src/modules/shared/i18n.js')).setLang('es'));
});
test('cast studio previews, edits and restores a character with its rig and manual changes', async ({
  page,
}, info) => {
  await page.locator('#btn-cast-studio').click();
  const dialog = page.locator('#cast-studio');
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('[data-base]')).toHaveCount(12);
  await expect(dialog.locator('.cast-stats')).toContainText('16 clips');
  await expect
    .poll(() => dialog.locator('img').evaluateAll((images) => images.filter((i) => i.naturalWidth).length))
    .toBe(12);
  await page.screenshot({ path: info.outputPath('studio.png') });
  await dialog.locator('[data-base=vera]').click();
  await dialog.locator('[data-key=hat]').selectOption('cap');
  await dialog.locator('[data-key=jacket]').selectOption('pink');
  await dialog.locator('[data-undo]').click();
  await expect(dialog.locator('[data-key=jacket]')).toHaveValue('purple');
  await dialog.locator('[data-redo]').click();
  await dialog.locator('[data-clips]').selectOption('walk');
  await dialog.locator('[data-view=head]').click();
  await dialog.locator('[data-view=front]').click();
  const sprites = page.waitForEvent('download');
  await dialog.locator('[data-sprites]').click();
  const atlas = await sprites;
  expect(atlas.suggestedFilename()).toBe('Vera-walk-8x8.png');
  await atlas.saveAs(info.outputPath('vera-walk.png'));
  const download = page.waitForEvent('download');
  await dialog.locator('[data-glb]').click();
  expect((await download).suggestedFilename()).toBe('Vera.glb');
  await dialog.locator('[data-create]').click();
  await expect(dialog).toHaveCount(0);
  await page.evaluate(() => {
    const s = window.__LOWPOLY64_STATE__,
      g = s.userObjects.children.at(-1);
    g.getObjectByName('HAND_L').scale.x = 1.33;
    g.position.x = 4.25;
  });
  await page.locator('#btn-edit-character').click();
  await expect(dialog.locator('[data-key=hat]')).toHaveValue('cap');
  await dialog.locator('[data-key=hair]').selectOption('braids');
  await dialog.locator('[data-create]').click();
  const result = await page.evaluate(async () => {
    const { serializeScene, deserializeScene, serializeGroupAsImportJSON } = await import(
      '/src/modules/viewport/persistence.js'
    );
    const { importObjectFromJSON } = await import('/src/modules/viewport/json-import.js');
    const { undo, redo } = await import('/src/modules/shared/undo.js');
    const s = window.__LOWPOLY64_STATE__;
    const inspect = () => {
      const g = s.userObjects.children.at(-1);
      return [
        g.userData.castRecipe?.hair,
        g.userData.castRecipe?.jacket,
        g.getObjectByName('HAND_L')?.scale.x,
        g.position.x,
        g.userData.animationClips?.length,
      ];
    };
    const edited = inspect();
    undo();
    const previous = inspect();
    redo();
    const again = inspect();
    const full = serializeGroupAsImportJSON(s.userObjects.children.at(-1));
    await deserializeScene(serializeScene());
    const restored = inspect();
    const complete = await importObjectFromJSON(JSON.stringify(full));
    const imported = complete.success ? inspect() : complete.error;
    const short = await importObjectFromJSON(
      JSON.stringify({ format: 'retrovisor-cast', cast: { base: 'rio', hat: 'leaf' } }),
    );
    return {
      edited,
      previous,
      again,
      restored,
      imported,
      short: short.success && s.userObjects.children.at(-1).userData.castRecipe?.hat,
    };
  });
  expect(result.edited).toEqual(['braids', 'pink', 1.33, 4.25, 16]);
  expect(result.previous[0]).toBe('low_pony');
  expect(result.again).toEqual(result.edited);
  expect(result.restored).toEqual(result.edited);
  expect(result.imported).toEqual(result.edited);
  expect(result.short).toBe('leaf');
  await assertNoPageErrors(page);
});
test('compact recipe, natural language, Ollama and stale responses stay isolated from the scene', async ({
  page,
}, info) => {
  await page.route('**/agent/config', (r) =>
    r.fulfill({ json: { assistantUrl: 'http://127.0.0.1:47831/assistant' } }),
  );
  let calls = 0;
  let resume;
  const delayed = new Promise((done) => {
    resume = done;
  });
  await page.route('**/assistant/design', async (r) => {
    calls++;
    const request = r.request().postDataJSON();
    expect(request).toMatchObject({ kind: 'cast', model: 'small', baseUrl: 'http://192.168.1.7:11434' });
    if (calls === 2) await delayed;
    await r.fulfill({
      json: {
        kind: 'cast',
        plan: { base: 'luma', hair: 'braids' },
        model: 'small',
        choices: { hair: 'braids' },
        fixed: ['base'],
        outputTokens: 12,
      },
    });
  });
  await page.evaluate(() =>
    window.openCastStudio({ assistant: true, connection: { model: 'small', baseUrl: '192.168.1.7' } }),
  );
  const dialog = page.locator('#cast-studio');
  await dialog.locator('[data-brief]').fill('Una maga de Nintendo 64 con sombrero y trenzas');
  await dialog.locator('[data-offline]').click();
  await expect(dialog.locator('[data-key=body]')).toHaveValue('n64_classic');
  await dialog.locator('[data-generate]').click();
  await expect(dialog.locator('[data-status]')).toContainText('12 tokens');
  await page.screenshot({ path: info.outputPath('assistant.png') });
  await dialog.locator('[data-generate]').click();
  await expect.poll(() => calls).toBe(2);
  await dialog.locator('[data-base=bruno]').click();
  resume();
  await expect(dialog.locator('[data-status]')).toContainText('cambios');
  await dialog.locator('[data-json]').fill('{"base":"nope"}');
  await dialog.locator('[data-apply]').click();
  await expect(dialog.locator('[data-status]')).toContainText('base');
  await expect(dialog.locator('[data-name]')).toHaveValue('Bruno');
  await dialog.locator('[data-json]').fill('{"hair":"braids","scarf":"red"}');
  await dialog.locator('[data-apply]').click();
  await expect(dialog.locator('[data-name]')).toHaveValue('Bruno');
  await expect(dialog.locator('[data-key=hair]')).toHaveValue('braids');
  await dialog
    .locator('[data-json]')
    .fill('~~~json\n{"base":"nima","pack":"flowers"}\n~~~'.replaceAll('~', String.fromCharCode(96)));
  await dialog.locator('[data-apply]').click();
  await expect(dialog.locator('[data-key=pack]')).toHaveValue('flowers');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: info.outputPath('mobile.png') });
  expect(await dialog.evaluate((d) => d.scrollWidth <= d.clientWidth)).toBe(true);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  expect(await page.evaluate(() => window.__LOWPOLY64_STATE__.userObjects.children.length)).toBe(0);
  await assertNoPageErrors(page);
});
test('agent creates, inspects, patches and commits cast drafts through validated commands', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const { executeAgentCommand } = await import('/src/modules/agent/agent-command-api.js');
    const run = async (n, a) => {
      const r = await executeAgentCommand(n, a);
      if (!r.ok) throw Error(n + ' ' + JSON.stringify(r.error));
      return r.data;
    };
    const catalog = await run('search_character_catalog', { engine: 'cast', query: 'mecánica' });
    const draft = await run('build_character_draft', {
      recipe: { cast: { base: 'tilo', hat: 'cap' } },
      operation_id: 'cast-1',
    });
    const draft_id = draft.draftId;
    const checked = await run('validate_character_recipe', { recipe: { cast: { base: 'tilo' } } });
    const patched = await run('patch_character_draft', {
      draft_id,
      operation_id: 'cast-2',
      expected_revision: 0,
      patch: { cast: { jacket: 'red' } },
    });
    const views = await run('render_character_views', { draft_id, size: 160 });
    const evaluation = await run('evaluate_character', { draft_id });
    const committed = await run('commit_character_draft', {
      draft_id,
      expected_revision: 1,
      operation_id: 'cast-3',
    });
    const inspected = await run('get_character_recipe', { id: committed.id });
    const fromCatalog = await run('build_character_draft', { catalog_id: 'cast:nima', operation_id: 'cast-4' });
    const current = await run('build_character_draft', {
      source_id: committed.id,
      recipe: { cast: { detail: 'lite' } },
      operation_id: 'cast-5',
    });
    return {
      catalog: catalog.items[0]?.id,
      valid: checked.ok,
      patch: patched.recipe,
      views: views.views.length,
      ok: evaluation.valid,
      recipe: inspected.recipe,
      other: fromCatalog.recipe,
      detail: current.recipe.cast.detail,
    };
  });
  expect(result).toMatchObject({
    catalog: 'cast:vera',
    valid: true,
    patch: { cast: { base: 'tilo', hat: 'cap', jacket: 'red' } },
    views: 3,
    ok: true,
    other: { cast: { base: 'nima' } },
    detail: 'lite',
  });
  expect(result.recipe).toEqual(result.patch);
  await assertNoPageErrors(page);
});
