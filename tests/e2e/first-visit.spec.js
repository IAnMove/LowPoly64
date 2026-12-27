// The first visit of somebody who has just heard of Retrovisor: a key, a
// puppet that speaks, its GLB, an object and a scene. The replies are real ones
// of DeepSeek, kept in tests/fixtures/recorrido, so the walk costs nothing.
import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { setModel } from './helpers/ai-settings.js';
import { limitSoftwareRendering } from './helpers/scene-rendering.js';

const KEY = 'sk-retrovisor-fictitious-test-only', SERVER = 'https://api.nan.builders/v1/chat/completions';
const reply = id => JSON.parse(readFileSync(new URL(`../fixtures/recorrido/${id}.json`, import.meta.url)));

// Two syllables with a silence between them, as somebody would record them.
function recording(name) {
  const rate = 16000, samples = rate * 1.5, file = Buffer.alloc(44 + samples * 2);
  file.write('RIFF', 0); file.writeUInt32LE(36 + samples * 2, 4); file.write('WAVEfmt ', 8);
  file.writeUInt32LE(16, 16); file.writeUInt16LE(1, 20); file.writeUInt16LE(1, 22); file.writeUInt32LE(rate, 24); file.writeUInt32LE(rate * 2, 28); file.writeUInt16LE(2, 32); file.writeUInt16LE(16, 34);
  file.write('data', 36); file.writeUInt32LE(samples * 2, 40);
  for (let i = 0; i < samples; i++) { const t = i / rate; if ((t > 0.2 && t < 0.5) || (t > 0.9 && t < 1.2)) file.writeInt16LE(Math.round(16000 * Math.sin(2 * Math.PI * 400 * t)), 44 + i * 2); }
  return { name: name + '.wav', mimeType: 'audio/wav', buffer: file };
}

// How far the nodes of the mouth move during a clip of a GLB, in turn or in size.
function mouth(file, clipName) {
  const length = file.readUInt32LE(12), json = JSON.parse(file.subarray(20, 20 + length)), body = file.subarray(28 + length);
  const clip = json.animations.find(a => a.name === clipName), moves = [];
  for (const { target, sampler } of clip?.channels ?? []) {
    if (!/^(Jaw|Mouth)/.test(json.nodes[target.node].name) || !['rotation', 'scale'].includes(target.path)) continue;
    const data = json.accessors[clip.samplers[sampler].output], view = json.bufferViews[data.bufferView], width = target.path === 'scale' ? 3 : 4;
    const float = data.componentType === 5126, start = (view.byteOffset ?? 0) + (data.byteOffset ?? 0), step = view.byteStride ?? width * (float ? 4 : 2);
    const values = Array.from({ length: data.count }, (_, i) => float ? body.readFloatLE(start + i * step) : body.readInt16LE(start + i * step) / 32767);
    moves.push(Math.max(...values) - Math.min(...values));
  }
  return { clips: json.animations.map(a => a.name), moves: Math.max(0, ...moves) };
}

async function visit(page, language) {
  await limitSoftwareRendering(page);
  const queue = [], sent = [], errors = [], origin = new URL(test.info().project.use.baseURL).origin;
  page.on('pageerror', e => errors.push(e.message));
  await page.route(target => target.origin !== origin, route => {
    // The versions of a character, imagined first, did not exist on the day of the recording.
    if (route.request().postData()?.includes('You are the art director of a workshop of characters')) return route.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': 'null' }, json: { choices: [{ finish_reason: 'stop', message: { content: '{"takes":[]}' } }] } });
    if (route.request().postData()?.includes('{\\"versions\\"')) return route.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': 'null' }, json: { choices: [{ finish_reason: 'stop', message: { content: '{"versions":[]}' } }] } });
    // The recorded replies were not thought over, and the app asks such a one to try once more: here the first is what there is.
    if (route.request().postData()?.includes('Think it over with care')) return route.abort();
    const request = route.request(), next = request.method() === 'POST' && request.url() === SERVER && queue.shift();
    if (!next) return route.abort();
    sent.push(request);
    return route.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': 'null' }, json: { choices: [{ finish_reason: 'stop', message: { content: next.content } }], usage: next.usage } });
  });
  await page.addInitScript(lang => { if (window === window.top) localStorage.setItem('lowpoly64-lang', lang); }, language);
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__LOWPOLY64_READY__);
  const panel = page.locator('#ask-panel');
  await page.locator('#btn-ask').click();
  await setModel(page, { server: 'nan', key: KEY, from: panel.locator('[data-ai-settings]') });
  await expect(panel.locator('[data-link]')).toContainText('deepseek-v4-flash');

  const state = () => page.evaluate(() => window.__LOWPOLY64_STATE__.userObjects.children.map(g => ({ name: g.name, style: g.userData.character?.style, heads: g.userData.character?.plan.cabeza?.cuantas })));
  async function ask(id) {
    const { idea, kind = '', style, replies } = reply(id);
    queue.push(...replies);
    await panel.locator('[data-idea]').fill(idea);
    await panel.locator(`[data-kind="${kind}"]`).click();
    if (style) await panel.locator('[data-style]').selectOption(style);
    await panel.locator('[data-go]').click();
    await expect(panel.locator('[data-status]')).toContainText(language === 'es' ? 'Creado. ' : 'Created. ', { timeout: 150000 });
    await expect(panel.locator('[data-steps] li:not([data-state=done])')).toHaveCount(0);
    expect(queue, 'replies left over: the app asked fewer times than on the day of the recording').toHaveLength(0);
    return state();
  }
  async function speak(name) {
    await panel.locator('[data-voice]').click();
    const studio = page.locator('#character-pieces');
    await expect(studio).toHaveAttribute('data-shown', /./, { timeout: 60000 });
    await expect(studio.locator('[data-status]')).toHaveText('', { timeout: 60000 });
    await studio.locator('[data-audio]').setInputFiles(recording(name));
    await expect(studio.locator('[data-voices] li')).toHaveCount(1, { timeout: 30000 });
    await studio.locator('[data-quality]').selectOption('juego');
    const waiting = page.waitForEvent('download', { timeout: 120000 });
    await studio.locator('[data-export]').click();
    const file = await waiting, read = mouth(await readFile(await file.path()), name);
    expect(file.suggestedFilename()).toMatch(/^[a-z0-9-]+\.glb$/);
    expect(read.clips).toHaveLength(16);
    expect(read.moves).toBeGreaterThan(0.05);
    return studio;
  }
  const clean = async () => {
    expect(errors).toEqual([]);
    for (const request of sent) expect(request.postData()).not.toContain(KEY);
    expect(await page.evaluate(key => [document.documentElement.outerHTML, JSON.stringify({ ...localStorage, 'retrovisor.ai.v1': '' }), JSON.stringify(sessionStorage)].some(text => text.includes(key)), KEY)).toBe(false);
  };
  return { page, panel, ask, speak, clean };
}

test('Spanish: a puppet speaks and leaves as a GLB, and an object joins it', async ({ page }) => {
  test.setTimeout(240000);
  const { panel, ask, speak, clean } = await visit(page, 'es');
  expect(await ask('es-cute')).toMatchObject([{ style: 'marioneta-cute' }]);
  const studio = await speak('Hola a todos');
  await expect(studio.locator('[data-voice]')).toContainText('no crea voces');
  await studio.locator('[data-insert]').click();
  await expect(studio).toHaveCount(0, { timeout: 120000 });
  expect(await page.evaluate(() => window.__LOWPOLY64_STATE__.userObjects.children[0].userData.character.voices.map(v => v.name))).toEqual(['Hola a todos']);
  // The key is still there for the next thing.
  await page.locator('#btn-ask').click();
  await expect(panel.locator('[data-link]')).toContainText('Modelo: ');
  expect(await ask('es-taza')).toHaveLength(2);
  await clean();
});

test('Spanish: one sentence brings a castle and its dragon of three heads', async ({ page }) => {
  test.setTimeout(240000);
  const { ask, clean } = await visit(page, 'es');
  const made = await ask('es-dragon');
  expect(made.length).toBeGreaterThan(5);
  expect(made.filter(one => one.style)).toMatchObject([{ heads: 3 }]);
  await clean();
});

test('English: a foam puppet speaks and leaves as a GLB', async ({ page }) => {
  test.setTimeout(240000);
  const { ask, speak, clean } = await visit(page, 'en');
  expect(await ask('en-foam')).toMatchObject([{ style: 'marioneta-espuma' }]);
  await expect((await speak('Hello there')).locator('[data-voice]')).toContainText('does not create voices');
  await clean();
});
