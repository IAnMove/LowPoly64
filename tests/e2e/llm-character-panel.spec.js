import fs from 'node:fs/promises';
import path from 'node:path';
import { test, expect } from '@playwright/test';
import { bootstrapApp } from './helpers/app.js';
import { limitSoftwareRendering } from './helpers/scene-rendering.js';

test.beforeEach(async ({page}) => { await limitSoftwareRendering(page); });

test('agent panel previews full images, downloads complete JSON and identifies the current editor', async ({ page }) => {
  test.setTimeout(120000);
  const definition = { name: 'Prueba del panel', rows: Array.from({ length: 151 }, (_, index) => ({ index, value: `Pieza ${index}` })), notes: 'complete '.repeat(700) };
  const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l9sAAAAASUVORK5CYII=';
  let submitted;
  await page.route('**/agent/config', route => route.fulfill({ json: { assistantUrl: 'http://127.0.0.1:47899/assistant', webSocketUrl: 'ws://127.0.0.1:47899/unavailable' } }));
  await page.route('**/assistant/status', route => route.fulfill({ json: { providers: { ollama: { configured: true, local: true, defaultModel: 'ui-test-model' } } } }));
  await page.route('**/assistant/probe', route => route.fulfill({ json: { ok: false, model: 'ui-test-model', capabilities: { tools: true, vision: false, structuredJson: true }, manualReviewRequired: true } }));
  await page.route('**/assistant/chat', async route => {
    submitted = route.request().postDataJSON();
    const events = [
      { type: 'tool_completed', name: 'export_character_asset', ok: true, artifacts: [{ kind: 'json', mimeType: 'application/json', encoding: 'json', filename: 'personaje-completo.json', data: definition }, { kind: 'image', mimeType: 'image/png', encoding: 'base64', filename: 'vista.png', data: png }] },
      { type: 'visual_review_required', message: 'Las vistas están listas para tu revisión.' },
      { type: 'text_delta', delta: 'Texto provisional del proveedor.' },
      { type: 'completed', text: 'Archivos preparados para la prueba del panel.' },
    ];
    await route.fulfill({ contentType: 'application/x-ndjson', body: events.map(event => JSON.stringify(event)).join('\n') + '\n' });
  });
  await bootstrapApp(page, '/', { requireEditorModals: false, storage: { 'lowpoly64-lang': 'es' } });
  await page.locator('#workspace-ai-tab').click();
  await page.getByRole('button', { name: 'Chat local', exact: true }).click();
  await page.getByRole('button', { name: 'COMPROBAR', exact: true }).click();
  await expect(page.locator('.rv-agent-capabilities')).toContainText('visión ✗');
  await page.locator('.rv-agent-input').fill('Guarda el personaje');
  await page.locator('.rv-agent-send').click();
  await expect(page.locator('.rv-agent-artifact')).toHaveCount(2, {timeout: 20000});
  await expect(page.locator('.rv-agent-artifact img')).toBeVisible();
  await expect(page.locator('.rv-agent-messages')).toContainText('revisión');
  await expect(page.locator('.rv-agent-assistant').last()).toHaveText('Archivos preparados para la prueba del panel.');
  const downloadPromise = page.waitForEvent('download');
  await page.locator('.rv-agent-artifact').first().getByRole('link').click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('personaje-completo.json');
  const saved = path.join(process.cwd(), 'artifacts', 'llm-character-control', 'panel-download.json');
  await fs.mkdir(path.dirname(saved), { recursive: true });
  await download.saveAs(saved);
  expect(JSON.parse(await fs.readFile(saved, 'utf8'))).toEqual(definition);
  expect(submitted.sessionId).toBe(await page.evaluate(() => sessionStorage.getItem('retrovisor-agent-session')));
});

test('agent remembers the current object across preview, placement and follow-up edits', async ({ page }) => {
  const previewId = 'preview_35924517-3c33-423d-8dd5-9005d1d3414e';
  const id = 'rv_8866554433221100';
  const requests = [];
  const results = [
    { name: 'preview_object', result: { data: { previewId, pieces: 34, triangles: 616, issues: [] } } },
    { name: 'commit_object', result: { changedIds: [id], data: { totalParts: 34 } } },
  ];
  await page.route('**/agent/config', route => route.fulfill({ json: { assistantUrl: 'http://127.0.0.1:47899/assistant', webSocketUrl: 'ws://127.0.0.1:47899/unavailable' } }));
  await page.route('**/assistant/status', route => route.fulfill({ json: { providers: { openai: { configured: true, defaultModel: 'gpt-6.2-astra' } } } }));
  await page.route('**/assistant/chat', async route => {
    requests.push(route.request().postDataJSON().messages);
    const operation = results.shift();
    const events = operation ? [{ type: 'tool_completed', ok: true, ...operation }] : [];
    events.push({ type: 'completed', text: 'Listo.' });
    await route.fulfill({ contentType: 'application/x-ndjson', body: events.map(line => JSON.stringify(line)).join('\n') });
  });
  await bootstrapApp(page, '/', { requireEditorModals: false, storage: { 'lowpoly64-lang': 'es' } });
  await page.locator('#workspace-ai-tab').click();
  await page.getByRole('button', { name: 'Chat local', exact: true }).click();
  const request = async text => {
    await page.locator('.rv-agent-input').fill(text);
    await page.locator('.rv-agent-send').click();
    await expect(page.locator('.rv-agent-assistant').last()).toHaveText('Listo.', {timeout: 20000});
    await expect(page.locator('.rv-agent-send')).toBeEnabled();
  };
  await request('Muéstrame una radio');
  await expect(page.locator('.rv-agent-messages')).toContainText('34 piezas · 616 triángulos');
  await request('Añádela');
  expect(requests[1].at(-2).content).toContain(previewId);
  await request('Cambia los botones');
  expect(requests[2].at(-2).content).toContain(id);
  expect(JSON.stringify(requests[2])).not.toContain(previewId);
  await page.getByRole('button', { name: 'LIMPIAR', exact: true }).click();
  await request('Otra idea');
  expect(requests[3]).toEqual([{ role: 'user', content: 'Otra idea' }]);
});
