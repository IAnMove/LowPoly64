import { expect, test } from '@playwright/test';
import { createCompanionServer } from '../../server/agent/companion.js';
import { callCompanionCommand } from '../../server/agent/command-client.js';
import { pairPage } from './helpers/companion.js';

const PORT = 47831;
const TOKEN = 'playwright-agent-token-with-enough-entropy';
let companion;

test.use({ viewport: { width: 800, height: 600 } });

async function command(name, args = {}) {
  return callCompanionCommand(name, args, {
    host: '127.0.0.1',
    port: PORT,
    token: TOKEN,
  });
}

test.beforeAll(async () => {
  companion = createCompanionServer({
    host: '127.0.0.1',
    port: PORT,
    token: TOKEN,
    allowedOrigins: ['http://127.0.0.1:41733'],
    commandTimeoutMs: 20_000,
  });
  await companion.listen();
});

test.beforeEach(({ page }) => pairPage(page, TOKEN));

test.afterAll(async () => {
  await companion?.close();
});

test('agent can reuse component source and replace one module for all instances', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/');
  await page.waitForFunction(() => window.__LOWPOLY64_READY__);
  await expect.poll(() => companion.registry.sessions.size, { timeout: 20000 }).toBe(1);
  const guide = await command('get_object_capabilities', { example: 'bonsai', component: 'hook' });
  expect(guide.data.example.parts.find(p => p.name === 'trunk').path[0][3]).toBeGreaterThan(0);
  const module = guide.data.module;
  const first = await command('preview_object', { render: false, recipe: {
    name: 'Hooks', modules: [module], parts: [{ name: 'pair', use: module.name, at: [1, 0, 0], mirror: 'x' }],
  } });
  expect(first.data.layout[0].use).toBe(module.name);
  const changed = await command('preview_object', { base: first.data.previewId, render: false,
    recipe: { modules: [{ name: module.name, parts: [module.parts[0]] }] },
  });
  expect(changed.data.pieces).toBe(2);
  expect(changed.data.pieces).toBeLessThan(first.data.pieces);
  expect(changed.data.inScene).toBe(false);
  const all = await command('preview_object', { base: 'seaplane', recipe: {}, render: 'all' });
  expect(all.artifacts.map(a => a.view)).toEqual(['three-quarter', 'front', 'profile', 'back']);
  expect(all.data.issues).toEqual([]);
});

test('agent reviews a prop, corrects one part and exports the committed group', async ({ page }, testInfo) => {
  test.setTimeout(150_000);
  await page.goto('/');
  await page.waitForFunction(() => window.__LOWPOLY64_READY__);
  await expect.poll(() => companion.registry.sessions.size, { timeout: 20000 }).toBe(1);
  const search = await command('search_templates', { query: 'chair' });
  expect(search.data.templates[0].id).toBe('chair');
  const initial = await command('get_scene_summary', { include_bounds: false });
  expect(initial.data.bounds).toBeUndefined();
  const guide = await command('get_object_capabilities', { example: 'radio' });
  const recipe = guide.data.example;
  const fromStarter = await command('preview_object', { base: 'radio', recipe: {
    parts: [{ ...recipe.parts[0], name: 'duplicate' }],
  }, render: false });
  expect(fromStarter.data.issues.find(issue => issue.id === 'coincident').pairs).toEqual([['case', 'duplicate']]);
  const first = await command('preview_object', { recipe });
  expect(first.ok, JSON.stringify(first.error)).toBe(true);
  expect(first.data.pieces).toBe(34);
  expect(first.data.issues).toEqual([]);
  expect(first.artifacts.map(a => a.view)).toEqual(['three-quarter', 'front', 'profile']);
  for (const artifact of first.artifacts) {
    const body = Buffer.from(artifact.data, 'base64');
    expect(body.readUInt32BE(0)).toBe(0x89504e47);
    await testInfo.attach(artifact.view, { body, contentType: 'image/png' });
  }
  const gap = await command('preview_object', {
    base: first.data.previewId, render: false,
    recipe: { parts: [{ name: 'grip', shape: 'box', size: [2, 0.25, 0.3], at: [0, 7, 0] }] },
  });
  // Both the surface measurement and the connectivity summary are actionable.
  expect(gap.data.issues).toEqual(expect.arrayContaining([
    expect.objectContaining({ id: 'MESH_GAP', piece: 'grip', related: 'handle_post' }),
    expect.objectContaining({ id: 'disconnected', parts: expect.arrayContaining(['grip']) }),
  ]));
  const fixed = await command('preview_object', {
    base: gap.data.previewId, render: false,
    recipe: { parts: [recipe.parts.find(part => part.name === 'grip')], palette: { body: '#225599' } },
  });
  expect(fixed.data.issues).toEqual([]);
  expect((await command('get_scene_summary')).data.history).toEqual(initial.data.history);
  const args = { preview_id: fixed.data.previewId, position: [1, 0, 0] };
  const placed = await command('commit_object', args);
  expect(placed.ok, JSON.stringify(placed.error)).toBe(true);
  expect(placed.data.bounds.min[1]).toBeCloseTo(0, 4);
  expect(placed.data.parts[0].id).toMatch(/^rv_/);
  expect(placed.data.appearance.color).toBe('#225599');
  const pageOne = await command('list_objects', { parent_id: placed.data.id, limit: 3 });
  expect(pageOne.data.total).toBe(34);
  expect(pageOne.data.nextOffset).toBe(3);
  const pageTwo = await command('list_objects', { parent_id: placed.data.id, offset: pageOne.data.nextOffset });
  expect(pageTwo.data.objects[0].id).toBe(placed.data.parts[3].id);
  expect(pageTwo.data.nextOffset).toBeNull();
  expect((await command('commit_object', args)).error.code).toBe('PREVIEW_NOT_FOUND');
  expect((await command('add_template', { template_id: 'missing-template', name: 'BAD' })).error.code).toBe('TEMPLATE_NOT_FOUND');
  expect((await command('get_object', { id: placed.data.id })).data.name).toBe(recipe.name);
  const glb = await command('export_selected_object', { format: 'glb' });
  expect(glb.ok, JSON.stringify(glb.error)).toBe(true);
  expect(Buffer.from(glb.artifacts[0].data, 'base64').toString('ascii', 0, 4)).toBe('glTF');
  const json = await command('export_selected_object');
  expect(json.artifacts[0].data.pieces).toHaveLength(34);
  await command('undo');
  expect((await command('get_scene_summary')).data.topLevelCount).toBe(initial.data.topLevelCount);
  await command('redo');
  expect((await command('get_object', { id: placed.data.id })).ok).toBe(true);
  await page.goto('about:blank');
  await expect.poll(() => companion.registry.sessions.size).toBe(0);
});

test('agent inspects, edits, captures, corrects, and uses undo/redo on the real editor', async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto('/');
  await page.waitForFunction(() => window.__LOWPOLY64_READY__ === true);
  await expect.poll(() => companion.registry.sessions.size, { timeout: 20000 }).toBe(1);

  const status = await command('get_application_status');
  expect(status.ok).toBe(true);
  expect(status.data.ready).toBe(true);

  const created = await command('add_primitive', {
    type: 'cube',
    name: 'AGENT TEST CUBE',
    transform: {
      position: [0, 1, 0],
      rotation_degrees: [0, 0, 0],
      scale: [1, 1, 1],
    },
  });
  expect(created.ok).toBe(true);
  const id = created.changedIds[0];
  expect(id).toMatch(/^rv_/);

  const selected = await command('select_objects', { ids: [id], mode: 'replace' });
  expect(selected.data.selectedIds).toEqual([id]);

  const moved = await command('update_object_transform', {
    id,
    position: [2, 1.5, -1],
    rotation_degrees: [0, 35, 0],
    scale: [1.2, 0.8, 1],
    relative: false,
  });
  expect(moved.data.transform.position).toEqual([2, 1.5, -1]);

  const styled = await command('update_object_appearance', {
    id,
    name: 'AGENT BLUE CUBE',
    color: '#4488ff',
    material: 'Phong',
    opacity: 0.9,
  });
  expect(styled.data.appearance.color).toBe('#4488ff');

  const firstCapture = await command('capture_viewport', {
    max_width: 256,
    max_height: 256,
    format: 'png',
  });
  expect(firstCapture.ok).toBe(true);
  expect(firstCapture.data.mimeType).toBe('image/png');
  expect(firstCapture.artifacts[0].data.length).toBeGreaterThan(1_000);
  expect(Buffer.from(firstCapture.artifacts[0].data, 'base64').readUInt32BE(0)).toBe(0x89504e47);

  const corrected = await command('update_object_transform', {
    id,
    position: [-0.5, 0, 0],
    rotation_degrees: null,
    scale: null,
    relative: true,
  });
  expect(corrected.data.transform.position).toEqual([1.5, 1.5, -1]);

  await command('undo');
  const afterUndo = await command('get_object', { id, detail: 'full' });
  expect(afterUndo.data.transform.position).toEqual([2, 1.5, -1]);

  await command('redo');
  const afterRedo = await command('get_object', { id, detail: 'full' });
  expect(afterRedo.data.transform.position).toEqual([1.5, 1.5, -1]);

  const secondCapture = await command('capture_viewport', {
    max_width: 256,
    max_height: 256,
    format: 'png',
  });
  expect(secondCapture.artifacts[0].data.length).toBeGreaterThan(1_000);
  expect(secondCapture.artifacts[0].data).not.toEqual(firstCapture.artifacts[0].data);

  await expect(command('delete_objects', { ids: [id], confirm: false }))
    .rejects.toMatchObject({ code: 'CONFIRMATION_REQUIRED' });
  // The model says confirm=true, but the person at the editor decides.
  const refused = command('delete_objects', { ids: [id], confirm: true });
  await page.getByRole('button', { name: 'No borrar' }).or(page.getByRole('button', { name: 'Keep' })).click();
  await expect(refused).resolves.toMatchObject({ ok: false, error: { code: 'USER_DENIED' } });
  expect((await command('get_object', { id, detail: 'compact' })).ok).toBe(true);
  const deleting = command('delete_objects', { ids: [id], confirm: true });
  await page.locator('.rv-ask button[value=ok]').click();
  const deleted = await deleting;
  expect(deleted.ok).toBe(true);

  await command('undo');
  const restored = await command('get_object', { id, detail: 'compact' });
  expect(restored.ok).toBe(true);

  await page.goto('about:blank');
  await expect.poll(async () => companion.registry.sessions.size).toBe(0);
  await expect(command('get_scene_summary')).rejects.toMatchObject({ code: 'NO_ACTIVE_EDITOR' });

  await page.goto('/');
  await page.waitForFunction(() => window.__LOWPOLY64_READY__ === true);
  // The bridge retries independently of the editor-ready event with a
  // backoff of up to 15 seconds. Wait for the session, then exercise it.
  await expect.poll(() => companion.registry.sessions.size, { timeout: 20000 }).toBe(1);
  expect((await command('get_scene_summary')).ok).toBe(true);
});
