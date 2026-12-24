import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { sceneExample as SCENE } from '../../src/modules/ask/scene-guide.js';
import { setModel, settingsOf } from './helpers/ai-settings.js';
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
  const panel = page.locator('#ask-panel');
  return { page, panel, replies, requests, errors, go: panel.locator('[data-go]'), idea: panel.locator('[data-idea]'), status: panel.locator('[data-status]') };
}
const connect = ({ page, panel }, options = {}) => setModel(page, { key: KEY, from: panel.locator('[data-ai-settings]'), ...options });
// Outside the settings that the person chose to keep, the key is nowhere.
const loose = page => page.evaluate(key => {
  const { 'retrovisor.ai.v1': _kept, ...rest } = { ...localStorage };
  return [document.documentElement.outerHTML, JSON.stringify(rest), JSON.stringify({ ...sessionStorage }), ...[...document.querySelectorAll('input,textarea')].map(e => e.value)].some(text => text.includes(key));
}, KEY);

test('a key, a sentence, and a scene with an object inside', async ({ page }) => {
  test.setTimeout(240000);
  const app = await open(page), { panel, replies, requests, idea, go, status } = app;
  await idea.fill('Un farol gigante en un campamento');
  // Without a key, creating leads to the settings and sends nothing.
  await go.click();
  await connect(app, { from: null });
  await expect(panel.locator('[data-link]')).toContainText('Modelo: deepseek-flash');
  expect(requests).toHaveLength(0);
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
  expect(await loose(page)).toBe(false);
  expect(app.errors).toEqual([]);
});

test('one key serves the editor after a reload, never another server, and one button deletes it', async ({ page }) => {
  test.setTimeout(180000);
  const app = await open(page, '/'), { panel, replies, requests, idea, go, status } = app, box = settingsOf(page), settings = panel.locator('[data-ai-settings]');
  await page.locator('#btn-ask').click();
  await connect(app);
  await panel.locator('[data-kind=object]').click();
  await idea.fill('Un farol');
  replies.push(LAMP);
  await go.click();
  await expect(status).toContainText('Creado.', { timeout: 90000 });
  replies.push(401);
  await go.click();
  await expect(status).toContainText('rechazó la clave');
  expect(await objects(page)).toBe(1);

  // Another server needs its own key.
  await settings.click();
  await expect(box.locator('[data-key]')).toHaveValue('');
  await expect(box.locator('[data-key]')).toHaveAttribute('placeholder', 'Clave guardada');
  await box.locator('[data-server=other]').click();
  await box.locator('[data-url]').fill('https://models.example.org/v1');
  await box.locator('[data-model]').fill('some-model');
  await box.locator('[data-save]').click();
  await expect(box.locator('[data-problem]')).toContainText('Pega tu clave de models.example.org');
  expect(requests).toHaveLength(2);
  await connect(app);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__LOWPOLY64_READY__);
  await page.locator('#btn-ask').click();
  await expect(panel.locator('[data-link]')).toContainText('some-model');
  await idea.fill('Un farol');
  replies.push({ parts: [{ kind: 'object', brief: 'Un farol' }] }, LAMP);
  await go.click();
  await expect(status).toContainText('Creado.', { timeout: 90000 });
  expect(requests.at(-1).url()).toBe(OTHER);
  expect(requests.at(-1).headers().authorization).toBe('Bearer ' + KEY);
  expect(requests.at(-1).postDataJSON().model).toBe('some-model');
  expect(await loose(page)).toBe(false);

  await settings.click();
  await box.locator('[data-forget]').click();
  expect(await page.evaluate(key => JSON.stringify({ ...localStorage }).includes(key), KEY)).toBe(false);
  await box.locator('[data-close]').click();
  await expect(settings).toHaveText('Configurar API key');
  // Not remembered, the key works until the page is left.
  await connect(app, { server: 'deepseek', remember: false });
  await expect(panel.locator('[data-link]')).toContainText('deepseek-flash');
  expect(await page.evaluate(key => JSON.stringify({ ...localStorage }).includes(key), KEY)).toBe(false);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__LOWPOLY64_READY__);
  await page.locator('#btn-ask').click();
  await expect(settings).toHaveText('Configurar API key');
  expect(app.errors).toEqual([]);
});

test('the puppet studio, the objects and the retro cast ask the same model', async ({ page }) => {
  test.setTimeout(240000);
  const app = await open(page, '/?studio=puppets&puppet=borrasca'), { replies, requests } = app, studio = page.locator('#puppet-studio');
  const cards = JSON.parse(readFileSync(new URL('../../src/modules/puppets/cards.json', import.meta.url)));
  await studio.locator('[data-idea]').fill('quiero un superhéroe');
  await studio.locator('[data-create]').click();
  await setModel(page, { key: KEY, from: null });
  expect(requests).toHaveLength(0);
  replies.push(Object.values(cards)[0]);
  await studio.locator('[data-create]').click();
  await expect(studio.locator('[data-own] button')).toHaveCount(1, { timeout: 60000 });
  expect(requests[0].headers().authorization).toBe('Bearer ' + KEY);
  expect(requests[0].postDataJSON().messages[1].content).toContain('quiero un superhéroe');
  await studio.locator('[data-close]').click();

  await page.evaluate(() => void window.openObjectStudio());
  const objectStudio = page.locator('#object-studio');
  await expect(objectStudio.locator('[data-link]')).toContainText('deepseek-flash');
  await objectStudio.locator('#os-brief').fill('Un farol');
  replies.push(LAMP);
  await objectStudio.locator('[data-generate]').click();
  await expect(objectStudio.locator('[data-name]')).toHaveText('Farol', { timeout: 60000 });
  await objectStudio.locator('[data-close]').click();

  await page.evaluate(() => void window.openCastStudio());
  const cast = page.locator('#cast-studio');
  await cast.locator('[data-tab=ai]').click();
  await expect(cast.locator('[data-link]')).toContainText('deepseek-flash');
  await cast.locator('[data-brief]').fill('Una maga con sombrero');
  replies.push(401);
  await cast.locator('[data-generate]').click();
  await expect(cast).toContainText('rechazó la clave');
  expect(requests).toHaveLength(3);
  expect(await loose(page)).toBe(false);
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
  const panel = page.locator('#ask-panel');
  await expect(page.locator('#btn-ask-phone')).toBeHidden();
  await panel.locator('[data-ai-settings]').click();
  await expect(settingsOf(page).locator('[data-get] a')).toHaveAttribute('href', 'https://platform.deepseek.com/api_keys');
  await expect(settingsOf(page).locator('[data-save]')).toHaveText('Save');
  await setModel(page, { key: KEY });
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
