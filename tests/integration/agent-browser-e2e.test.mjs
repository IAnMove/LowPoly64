import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import test from 'node:test';
import { chromium } from '@playwright/test';
import { createCompanionServer } from '../../server/agent/companion.js';
import { callCompanionCommand } from '../../server/agent/command-client.js';
import { callSceneTool } from '../../server/agent/scene-profile.js';

const APP_PORT = 41735;
const TOKEN = 'standalone-browser-e2e-token-123456789';
const ORIGIN = `http://127.0.0.1:${APP_PORT}`;

async function waitForHttp(url, timeoutMs = 90_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      // retry
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

test('standalone browser-to-companion-to-command E2E', { timeout: 540_000 }, async (t) => {
  const companion = createCompanionServer({
    host: '127.0.0.1',
    port: 0,
    token: TOKEN,
    allowedOrigins: [ORIGIN],
    commandTimeoutMs: 20_000,
  });
  let browser, vite;
  t.after(async () => {
    await browser?.close().catch(() => {});
    await companion.close().catch(() => {});
    vite?.kill('SIGTERM');
  });
  const { port: agentPort } = await companion.listen();
  vite = spawn(
    process.execPath,
    [
      'node_modules/vite/bin/vite.js',
      '--host', '127.0.0.1',
      '--port', String(APP_PORT),
      '--strictPort',
    ],
    {
      cwd: process.cwd(), stdio: 'ignore',
      env: { ...process.env, VITE_RETROVISOR_AGENT_URL: `http://127.0.0.1:${agentPort}/agent/config` },
    },
  );
  await waitForHttp(ORIGIN);
  browser = await chromium.launch({
    headless: true,
    executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH || undefined,
    args: ['--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'],
  });
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
  await page.addInitScript((key) => localStorage.setItem('retrovisor.companion.key.v1', key), TOKEN);

  await page.goto(ORIGIN, { waitUntil: 'domcontentloaded', timeout: 180_000 });
  await page.waitForFunction(() => window.__LOWPOLY64_READY__ === true, null, { timeout: 120_000 });
  while (companion.registry.sessions.size !== 1) {
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  const command = (name, args = {}) => callCompanionCommand(name, args, {
    host: '127.0.0.1',
    port: agentPort,
    token: TOKEN,
  });

  const placed = await callSceneTool(command, 'place_parts', {
    name: 'Off-center pair',
    roughness: 0.3, metalness: 0.55, opacity: 0.8,
    parts: [{ shape: 'box', at: [3, 5, -2], size: [1, 2, 1], rotation: [0, 0, 35], color: '#308080' }],
    copies: [[2, 0, 0]],
  });
  assert.equal(placed.ok, true, JSON.stringify(placed.error));
  assert.equal(placed.data.totalParts, 2);
  const world = await page.evaluate(() => {
    const root = window.__LOWPOLY64_STATE__.userObjects;
    root.updateMatrixWorld(true);
    return root.children[0].children.map(n => n.matrixWorld.elements.slice(12, 15).map(v => +v.toFixed(5)));
  });
  assert.deepEqual(world, [[3, 5, -2], [5, 5, -2]]);
  const surfaces = await page.evaluate(() => window.__LOWPOLY64_STATE__.userObjects.children[0].children.map(
    g => { const m = g.children[0].material; return [m.type, m.metalness, m.roughness, m.opacity]; },
  ));
  assert.deepEqual(surfaces, Array(2).fill(['MeshStandardMaterial', 0.55, 0.3, 0.8]));
  await command('undo');
  assert.equal(await page.evaluate(() => window.__LOWPOLY64_STATE__.userObjects.children.length), 0);

  const created = await command('add_primitive', { type: 'cube', name: 'STANDALONE E2E CUBE' });
  assert.equal(created.ok, true);
  const id = created.changedIds[0];
  await command('select_objects', { ids: [id], mode: 'replace' });
  await command('update_object_transform', {
    id,
    position: [2, 1.5, -1],
    rotation_degrees: [0, 35, 0],
    scale: [1.2, 0.8, 1],
    relative: false,
  });
  const overlay = () => page.evaluate(() => {
    const state = window.__LOWPOLY64_STATE__;
    return [state.transformControls.getHelper().visible, state.selectedMesh?.uuid, state.originalEmissive.size];
  });
  const selected = await overlay();
  assert.equal(selected[0], true);
  const capture = await command('capture_viewport', {
    max_width: 128,
    max_height: 128,
    format: 'png',
  });
  assert.equal(capture.data.mimeType, 'image/png');
  assert.deepEqual(await overlay(), selected);
  // A selected and an unselected static object must render identically for MCP.
  await command('select_objects', { ids: [id], mode: 'remove' });
  const clean = await command('capture_viewport', { max_width: 128, max_height: 128, format: 'png' });
  assert.equal(clean.artifacts[0].data === capture.artifacts[0].data, true);
  await command('select_objects', { ids: [id], mode: 'replace' });
  assert.ok(capture.artifacts[0].data.length > 1_000);
  assert.equal(Buffer.from(capture.artifacts[0].data, 'base64').readUInt32BE(0), 0x89504e47);
  await command('update_object_transform', {
    id,
    position: [-0.5, 0, 0],
    rotation_degrees: null,
    scale: null,
    relative: true,
  });
  await command('undo');
  assert.deepEqual((await command('get_object', { id, detail: 'compact' })).data.transform.position, [2, 1.5, -1]);
  await command('redo');
  assert.deepEqual((await command('get_object', { id, detail: 'compact' })).data.transform.position, [1.5, 1.5, -1]);
  await assert.rejects(
    command('delete_objects', { ids: [id], confirm: false }),
    (error) => error.code === 'CONFIRMATION_REQUIRED',
  );
  const deleting = command('delete_objects', { ids: [id], confirm: true });
  await page.locator('.rv-ask button[value=ok]').click();
  await deleting;
  await command('undo');
  assert.equal((await command('get_object', { id, detail: 'compact' })).ok, true);

  const shot = { position: [5,3,7], target: [0,1,0], fov: 47 };
  const lights = { sky: '#081349', horizon: '#f78442', fog: [9,40],
    ambient_intensity: 0.55, sun_intensity: 0.8,
    points: [{ at: [0,1.8,1], color: '#ffa244', intensity: 30, range: 8 }] };
  const terrain = { name: 'Clearing', size: [22,24], height: 2, flat_radius: 3,
    color: '#447740', edge_color: '#684935', seed: 33, segments: 14 };
  for (const [name,args] of [['set_camera',shot], ['set_lighting',lights], ['add_terrain',terrain]]) {
    const result = await callSceneTool(command, name, args);
    assert.equal(result.ok, true, JSON.stringify(result.error));
  }
  const summary = async () => (await command('get_scene_summary')).data;
  assert.equal((await summary()).meshCount, 2);
  await command('undo');
  assert.equal((await summary()).meshCount, 1);
  await command('undo');
  assert.equal((await summary()).lighting, undefined);
  await command('undo');
  assert.equal((await summary()).camera, undefined);
  for (let i = 0; i < 3; i++) await command('redo');
  assert.deepEqual((await summary()).lighting.points, lights.points);
  assert.equal((await summary()).camera.fov, 47);
  await command('update_object_appearance', { id, metalness: 0.3, roughness: 0.4 });
  const roundTrip = await page.evaluate(async () => {
    const { serializeScene, deserializeScene } = await import('/src/modules/viewport/persistence.js');
    const { exportGroupBuffer } = await import('/src/modules/agent/glb-artifact.js');
    const state = window.__LOWPOLY64_STATE__;
    const saved = serializeScene();
    await deserializeScene({ version: 2, objects: [] });
    const reset = !state.stage.rig && state.stage.guides.every(g => g.visible);
    await deserializeScene(saved);
    const restored = serializeScene();
    const glb = new DataView(await exportGroupBuffer(state.userObjects));
    const json = JSON.parse(new TextDecoder().decode(new Uint8Array(glb.buffer, 20, glb.getUint32(12,true))));
    return {
      reset, camera: restored.camera, lighting: restored.lighting,
      terrain: restored.objects[1].geometryParams.faces.length,
      colors: restored.objects[1].vertexColors?.length,
      metalness: restored.objects[0].metalness ?? restored.objects[0].mesh?.metalness,
      lights: json.extensions?.KHR_lights_punctual?.lights.map(l => l.type),
      fov: json.cameras?.[0]?.perspective?.yfov,
      settings: json.nodes.find(n => n.extras?.retrovisorScene)?.extras.retrovisorScene,
    };
  });
  assert.equal(roundTrip.reset, true);
  assert.equal(roundTrip.camera.fov, 47);
  assert.equal(roundTrip.metalness, 0.3);
  assert.equal(roundTrip.terrain, 392);
  assert.equal(roundTrip.colors, 225);
  assert.deepEqual(roundTrip.lights, ['directional','point']);
  assert.ok(Math.abs(roundTrip.fov - 47 * Math.PI / 180) < 1e-6);
  assert.deepEqual(roundTrip.settings.lighting, roundTrip.lighting);
  assert.deepEqual(roundTrip.lighting.points, lights.points);
  const posts = {
    name: 'Posts', snap_to_terrain: true, copies: [[8,0,0]],
    parts: [{ shape:'box', color:'#765', at:[0,6,0], size:[0.5,2,0.5] }],
  };
  const snapped = await callSceneTool(command, 'place_parts', posts);
  assert.equal(snapped.ok, true, JSON.stringify(snapped.error));
  const elevations = await page.evaluate(() => {
    const root = window.__LOWPOLY64_STATE__.userObjects;
    root.updateMatrixWorld(true);
    return root.children.at(-1).children.map(node => node.matrixWorld.elements[13]);
  });
  assert.ok(Math.abs(elevations[0] - 1) < 1e-5);
  assert.ok(elevations[1] > elevations[0]);
  const outside = await callSceneTool(command, 'place_parts', { ...posts, copies: [[150,0,0]] });
  assert.equal(outside.ok, false);
  assert.equal(outside.error.code, 'VALIDATION_ERROR');
  assert.match(outside.error.message, /outside the terrain/);
  assert.equal((await summary()).meshCount, 4);
  await page.goto('about:blank');
  while (companion.registry.sessions.size !== 0) {
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  await assert.rejects(command('get_scene_summary'), (error) => error.code === 'NO_ACTIVE_EDITOR');
  await page.goto(ORIGIN, { waitUntil: 'domcontentloaded', timeout: 180_000 });
  await page.waitForFunction(() => window.__LOWPOLY64_READY__ === true, null, { timeout: 120_000 });
  while (companion.registry.sessions.size !== 1) {
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  assert.equal((await command('get_scene_summary')).ok, true);
});
