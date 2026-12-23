import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { sceneExample as SCENE } from '../../src/modules/ask/scene-guide.js';
import { limitSoftwareRendering } from './helpers/scene-rendering.js';

const EXAMPLES = JSON.parse(readFileSync(new URL('../../src/modules/characters/examples.json', import.meta.url)));
const DEEPSEEK = 'https://api.deepseek.com/chat/completions', OTHER = 'https://models.example.org/v1/chat/completions';
const KEY = 'sk-retrovisor-fictitious-test-only';
const LAMP = { name: 'Farol', palette: { a: '#336E79', b: '#17243B', c: '#F9BE50' }, draw: ['base a box 0,5,0 40,10,40', 'mast b path 0,8,0,8 0,60,0,6 0,100,0,5', 'glow c ball 0,108,0 26,26,26'] };
const objects = page => page.evaluate(() => window.__LOWPOLY64_STATE__.userObjects.children.length);

// Nothing leaves the test: the provider is a queue of prepared replies.
async function open(page, url = '/?studio=ask') {
  await limitSoftwareRendering(page);
  const replies = [], requests = [], errors = [], origin = new URL(test.info().project.use.baseURL).origin;
  page.on('pageerror', e => errors.push(e.message));
  await page.route(target => target.origin !== origin, route => {
    const request = route.request();
    if (request.method() !== 'POST' || ![DEEPSEEK, OTHER].includes(request.url())) return route.abort();
    requests.push(request);
    const next = replies.shift();
    if (!next) return route.abort();
    if (typeof next === 'number') return route.fulfill({ status: next, headers: { 'Access-Control-Allow-Origin': 'null' }, body: KEY });
    return route.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': 'null' }, json: { choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(next) } }], usage: { prompt_tokens: 1000, completion_tokens: 200 } } });
  });
  await page.addInitScript(() => { if (window === window.top) localStorage.setItem('lowpoly64-lang', 'es'); });
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__LOWPOLY64_READY__);
  const panel = page.locator('#ask-panel'), frame = panel.frameLocator('[data-key] iframe');
  return { panel, frame, replies, requests, errors, go: panel.locator('[data-go]'), idea: panel.locator('[data-idea]'), status: panel.locator('[data-status]') };
}
async function connect({ panel, frame }) {
  await frame.locator('#key').fill(KEY);
  await frame.locator('#send').click();
  await expect(panel.locator('[data-link]')).toContainText('Modelo: ');
}

test('a key, a sentence, and a scene with an object inside', async ({ page }) => {
  test.setTimeout(240000);
  const app = await open(page), { panel, replies, requests, idea, go, status } = app;
  await idea.fill('Un farol gigante en un campamento');
  await expect(go).toBeDisabled();
  await connect(app);
  replies.push(
    { parts: [{ kind: 'object', name: 'Farol', brief: 'Un farol gigante', size: 3 }, { kind: 'scene', name: 'Campamento', brief: 'Un campamento junto a un lago' }] }, SCENE, LAMP);
  await go.click();
  await expect(status).toContainText('Creado.', { timeout: 150000 });
  await expect(panel.locator('[data-steps] li[data-state=done]')).toHaveCount(2);
  await expect(panel.locator('[data-cost]')).toContainText('3 peticiones');
  const lamp = await page.evaluate(() => {
    const group = window.__LOWPOLY64_STATE__.userObjects.children.at(-1);
    let low = Infinity, high = -Infinity;
    group.updateWorldMatrix(true, true);
    group.traverse(node => { if (node.isMesh) { node.geometry.computeBoundingBox(); const box = node.geometry.boundingBox.clone().applyMatrix4(node.matrixWorld); low = Math.min(low, box.min.y); high = Math.max(high, box.max.y); } });
    return { name: group.name, low, high };
  });
  expect(lamp.name).toBe('Farol');
  expect(lamp.high - lamp.low).toBeCloseTo(3, 1);
  expect(Math.abs(lamp.low)).toBeLessThan(0.3);
  for (const request of requests) {
    expect(request.headers().authorization).toBe('Bearer ' + KEY);
    expect(request.postData()).not.toContain(KEY);
  }
  expect(await page.evaluate(key => [document.documentElement.outerHTML, JSON.stringify(localStorage), JSON.stringify(sessionStorage)].some(text => text.includes(key)), KEY)).toBe(false);
  expect(app.errors).toEqual([]);
});

test('the key survives closing the panel, not a new address, and a refusal is explained', async ({ page }) => {
  test.setTimeout(180000);
  const app = await open(page, '/'), { panel, frame, replies, requests, idea, go, status } = app;
  await page.locator('#btn-ask').click();
  await connect(app);
  await panel.locator('[data-close]').click();
  await expect(panel).toBeHidden();
  await page.locator('#btn-ask').click();
  await panel.locator('[data-kind=object]').click();
  await idea.fill('Un farol');
  replies.push(LAMP);
  await go.click();
  await expect(status).toContainText('Creado.', { timeout: 90000 });
  expect(await objects(page)).toBe(1);
  replies.push(401);
  await go.click();
  await expect(status).toContainText('rechazó la clave');
  expect(await objects(page)).toBe(1);

  await panel.locator('[data-link]').click();
  await panel.locator('[data-server=other]').click();
  await panel.locator('[data-url]').fill('https://models.example.org/v1');
  await panel.locator('[data-model]').fill('some-model');
  await expect(frame.locator('label[for=key]')).toContainText('models.example.org');
  await expect(go).toBeDisabled();
  expect(requests).toHaveLength(2);
  await connect(app);
  replies.push({ parts: [{ kind: 'object', brief: 'Un farol' }] }, LAMP);
  await go.click();
  await expect(status).toContainText('Creado.', { timeout: 90000 });
  expect(requests.at(-1).url()).toBe(OTHER);
  expect(requests.at(-1).postDataJSON().model).toBe('some-model');
  expect(await objects(page)).toBe(2);
  // The address comes back after a reload. The key does not.
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__LOWPOLY64_READY__);
  await page.locator('#btn-ask').click();
  await expect(panel.locator('[data-url]')).toHaveValue(OTHER);
  await expect(go).toBeDisabled();
  expect(app.errors).toEqual([]);
});

test('two characters stand apart, keep their own height and the panel shows where they are', async ({ page }) => {
  test.setTimeout(240000);
  const app = await open(page), { replies, idea, go, status } = app;
  const plan = { ...Object.values(EXAMPLES)[0], altura: 1.4 };
  await connect(app);
  await idea.fill('Una pareja de amigos');
  replies.push({ parts: [{ kind: 'character', name: 'Uno', brief: 'Uno', size: 2.5 }, { kind: 'character', name: 'Dos', brief: 'Dos', size: 2.5 }] }, plan, plan);
  await go.click();
  await expect(status).toContainText('Creado.', { timeout: 200000 });
  const [one, two] = await page.evaluate(() => window.__LOWPOLY64_STATE__.userObjects.children.map(g => ({ at: g.position.toArray(), scale: g.scale.x })));
  expect(one.scale).toBeCloseTo(two.scale, 5);
  expect(Math.hypot(one.at[0] - two.at[0], one.at[2] - two.at[2])).toBeGreaterThan(0.4);
  const shown = await page.evaluate(() => [...document.querySelectorAll('#right-panel input')].map(i => parseFloat(i.value)));
  const far = two.at.find(v => Math.abs(v) > 0.2);
  expect(shown.some(v => Math.abs(v - far) < 0.06)).toBe(true);
  expect(app.errors).toEqual([]);
});

test('a puppet style invents a puppet, asks again after a broken card and offers the voice', async ({ page }) => {
  test.setTimeout(240000);
  const app = await open(page), { panel, replies, requests, errors, idea, go, status } = app;
  const card = JSON.parse(readFileSync(new URL('../../src/modules/characters/gothic/ideas-ocaso.json', import.meta.url))).find(c => c.nombre === 'Fray Silencio');
  await connect(app);
  await idea.fill('Un verdugo que no habla');
  await panel.locator('[data-kind=character]').click();
  await panel.locator('[data-style]').selectOption('marioneta-ocaso');
  replies.push('{"nombre": ', card);
  await go.click();
  await expect(status).toContainText('Creado.', { timeout: 150000 });
  await expect(panel.locator('[data-cost]')).toContainText('2 peticiones');
  expect(requests).toHaveLength(2);
  expect(requests[1].postData()).toContain('Un verdugo que no habla');
  expect(await page.evaluate(() => window.__LOWPOLY64_STATE__.userObjects.children[0].userData.character.style)).toBe('marioneta-ocaso');
  await panel.locator('[data-voice]').click();
  const studio = page.locator('#character-pieces');
  await expect(studio).toHaveAttribute('data-shown', 'Fray Silencio', { timeout: 60000 });
  await expect(studio.locator('[data-export]')).toBeVisible();
  expect(errors).toEqual([]);
});

test('on a phone in English the box is one tap away and speaks English up to the key', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => { if (window === window.top) localStorage.setItem('lowpoly64-lang', 'en'); });
  await page.route(target => /deepseek\.com$/.test(target.hostname), route => route.fulfill({ status: 402, headers: { 'Access-Control-Allow-Origin': 'null' }, body: '' }));
  await limitSoftwareRendering(page);
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__LOWPOLY64_READY__);
  await page.locator('#btn-ask-phone').click();
  const panel = page.locator('#ask-panel'), frame = panel.frameLocator('[data-key] iframe');
  await expect(page.locator('#btn-ask-phone')).toBeHidden();
  await expect(panel.locator('[data-get] a')).toHaveAttribute('href', 'https://platform.deepseek.com/api_keys');
  await frame.locator('#key').fill(KEY);
  await expect(frame.locator('#send')).toHaveText('Use this key');
  await frame.locator('#send').click();
  await panel.locator('[data-idea]').fill('A teapot');
  await panel.locator('[data-go]').click();
  await expect(panel.locator('[data-status]')).toHaveText('The DeepSeek account does not have enough credit.');
});

test('a character that arrives as little more than a name is asked for again', async ({ page }) => {
  test.setTimeout(180000);
  const app = await open(page), { panel, replies, requests, idea, go, status } = app;
  await connect(app);
  await idea.fill('Un pirata viejo con un loro');
  await panel.locator('[data-kind=character]').click();
  replies.push({ nombre: 'Capitán ' }, Object.values(EXAMPLES)[0]);
  await go.click();
  await expect(status).toContainText('Creado.', { timeout: 120000 });
  expect(requests).toHaveLength(2);
  expect(requests[1].postData()).toContain('in Spanish');
  expect(app.errors).toEqual([]);
});
