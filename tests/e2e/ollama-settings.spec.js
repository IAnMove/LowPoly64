import { test, expect } from '@playwright/test';
import { spanish } from './helpers/spanish.js';

test.use(spanish);

test('AGENT remembers a checked Ollama server and keeps conversations separate across servers', async ({ page }) => {
  const probes = [];
  const chats = [];
  // Mount the real panel without the viewport to exercise reloads and storage.
  await page.route('**/panel-test', route => route.fulfill({ contentType: 'text/html', body:
    '<!doctype html><meta charset="utf-8"><body><script type="module">import {initAssistantPanel} from "/src/modules/agent/assistant-panel.js"; initAssistantPanel();</script></body>' }));
  await page.route('**/agent/config', route => route.fulfill({ json: { assistantUrl: '/assistant' } }));
  await page.route('**/assistant/status', route => route.fulfill({ json: { providers: {
    openai: { configured: true, defaultModel: 'cloud' },
    ollama: { configured: true, defaultModel: 'default-model', baseUrl: 'http://127.0.0.1:11434' },
  } } }));
  await page.route('**/assistant/probe', route => {
    const request = route.request().postDataJSON();
    probes.push(request);
    if (request.baseUrl === 'http://10.1.1.9:11434') {
      return route.fulfill({ json: { ok: false, error: { message: 'fetch failed' } } });
    }
    return route.fulfill({ json: {
      endpoint: request.baseUrl, model: request.model || 'other', ok: false,
      checks: { connection: { ok: true, models: ['other', 'qwen3:4b'] } },
      capabilities: { tools: true, vision: false, structuredJson: true }, manualReviewRequired: true,
    } });
  });
  await page.route('**/assistant/chat', route => {
    chats.push(route.request().postDataJSON());
    return route.fulfill({ contentType: 'application/x-ndjson', body: JSON.stringify({ type: 'completed', text: 'Listo.' }) });
  });
  const open = async () => {
    await page.getByRole('button', { name: 'AGENT', exact: true }).click();
    await expect(page.locator('.rv-agent-status')).toContainText('LISTO');
  };
  const field = page.getByLabel('IP o URL de Ollama');
  const list = page.getByRole('button', { name: 'MODELOS', exact: true });
  const probe = page.getByRole('button', { name: 'COMPROBAR', exact: true });
  const send = async text => {
    await page.locator('.rv-agent-input').fill(text);
    await page.locator('.rv-agent-send').click();
    await expect(page.locator('.rv-agent-send')).toBeEnabled();
  };
  await page.goto('/panel-test');
  await open();
  await expect(field).toBeHidden();
  await page.getByLabel('Proveedor').selectOption('ollama');
  await field.fill('192.168.1.5');
  await list.click();
  const picker = page.getByLabel('Modelos instalados');
  await picker.selectOption('qwen3:4b');
  await probe.click();
  await expect(page.getByRole('status')).toContainText('Conexión guardada');
  const baseUrl = 'http://192.168.1.5:11434';
  expect(probes[0]).toMatchObject({ baseUrl, checks: ['connection'], model: null });
  expect(probes[1]).toMatchObject({ baseUrl, model: 'qwen3:4b' });
  await page.reload();
  await open();
  await expect(field).toHaveValue(baseUrl);
  await expect(page.getByLabel('Modelo', { exact: true })).toHaveValue('qwen3:4b');
  expect(probes).toHaveLength(2);
  await probe.click();
  await expect(page.getByRole('status')).toContainText('Conexión guardada');
  await send('Solo para el primero');
  expect(chats[0]).toMatchObject({ baseUrl, model: 'qwen3:4b', provider: 'ollama' });
  await field.fill('10.1.1.9');
  await expect(page.locator('.rv-agent-capabilities')).toContainText('tools ?');
  await send('Otro equipo');
  expect(chats).toHaveLength(1);
  await list.click();
  await expect(page.getByRole('status')).toContainText('Revisa la IP');
  await field.fill('http://usuario:clave@10.0.0.1');
  await list.click();
  await expect(page.getByRole('status')).toContainText('IP privada');
  expect(probes).toHaveLength(4);
  await field.fill('10.0.0.1:12222');
  await page.getByLabel('Modelo', { exact: true }).fill('qwen3:4b');
  await probe.click();
  await expect(page.getByRole('status')).toContainText('Conexión guardada');
  await send('Otro equipo');
  expect(chats[1].baseUrl).toBe('http://10.0.0.1:12222');
  expect(chats[1].messages).toEqual([{ role: 'user', content: 'Otro equipo' }]);
  await page.getByRole('button', { name: 'Restablecer' }).click();
  await expect(field).toHaveValue('');
  await page.reload();
  await open();
  await expect(field).toBeHidden();
});
