import assert from 'node:assert/strict';
import test from 'node:test';
import WebSocket from 'ws';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createCompanionServer } from '../server/agent/companion.js';
import { workerEnvironment } from '../server/agent/opencode-flash.js';

const TOKEN = 'test-token-with-enough-entropy-1234567890';
const ORIGIN = 'http://127.0.0.1:5173';

async function startCompanion(overrides = {}) {
  const companion = createCompanionServer({
    host: '127.0.0.1',
    port: 0,
    token: TOKEN,
    allowedOrigins: [ORIGIN],
    commandTimeoutMs: 500,
    heartbeatTimeoutMs: 1_000,
    ...overrides,
  });
  const address = await companion.listen();
  const baseUrl = `http://127.0.0.1:${address.port}`;
  return { companion, baseUrl, port: address.port };
}

function openEditor(port, sessionId = 'editor-1') {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(
      `ws://127.0.0.1:${port}/agent/browser?token=${encodeURIComponent(TOKEN)}`,
      { origin: ORIGIN },
    );
    socket.once('error', reject);
    socket.once('open', () => {
      socket.send(JSON.stringify({
        type: 'hello',
        sessionId,
        title: 'Test editor',
        visible: true,
      }));
    });
    socket.on('message', (raw) => {
      const message = JSON.parse(raw.toString());
      if (message.type === 'hello_ack') resolve(socket);
    });
  });
}

async function postCommand(baseUrl, body, token = TOKEN) {
  return fetch(`${baseUrl}/agent/command`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${token}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify(body),
  });
}

test('companion exposes browser config only to allowed origins', async (t) => {
  const { companion, baseUrl } = await startCompanion();
  t.after(() => companion.close());

  const rejected = await fetch(`${baseUrl}/agent/config`, {
    headers: { origin: 'http://malicious.invalid' },
  });
  assert.equal(rejected.status, 403);

  const accepted = await fetch(`${baseUrl}/agent/config`, {
    headers: { origin: ORIGIN },
  });
  assert.equal(accepted.status, 200);
  const config = await accepted.json();
  assert.match(config.webSocketUrl, /^ws:\/\/127\.0\.0\.1:/);
  assert.equal(config.paired, false);
  assert.equal(JSON.stringify(config).includes(TOKEN), false);
});

test('companion reports no active editor and rejects invalid bearer tokens', async (t) => {
  const { companion, baseUrl } = await startCompanion();
  t.after(() => companion.close());

  const unauthorized = await postCommand(baseUrl, { name: 'get_application_status', args: {} }, 'wrong');
  assert.equal(unauthorized.status, 401);

  const missing = await postCommand(baseUrl, { name: 'get_application_status', args: {} });
  assert.equal(missing.status, 503);
  assert.equal((await missing.json()).error.code, 'NO_ACTIVE_EDITOR');
});

test('companion routes a validated command to the active editor', async (t) => {
  const { companion, baseUrl, port } = await startCompanion();
  t.after(() => companion.close());
  const socket = await openEditor(port);
  t.after(() => socket.close());

  socket.on('message', (raw) => {
    const message = JSON.parse(raw.toString());
    if (message.type !== 'command') return;
    socket.send(JSON.stringify({
      type: 'command_result',
      requestId: message.requestId,
      result: { ok: true, command: message.name, changedIds: [], data: { ready: true } },
    }));
  });

  const response = await postCommand(baseUrl, { name: 'get_application_status', args: {} });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.ok, true);
  assert.equal(body.command, 'get_application_status');
});

test('disconnect cleanup permits a new editor session to reconnect', async (t) => {
  const { companion, baseUrl, port } = await startCompanion();
  t.after(() => companion.close());
  const first = await openEditor(port, 'same-editor');
  first.close();
  await new Promise((resolve) => first.once('close', resolve));

  const missing = await postCommand(baseUrl, { name: 'get_scene_summary', args: {} });
  assert.equal(missing.status, 503);

  const second = await openEditor(port, 'same-editor');
  t.after(() => second.close());
  second.on('message', (raw) => {
    const message = JSON.parse(raw.toString());
    if (message.type === 'command') {
      second.send(JSON.stringify({
        type: 'command_result',
        requestId: message.requestId,
        result: { ok: true, command: message.name, changedIds: [], data: { objectCount: 0 } },
      }));
    }
  });
  const reconnected = await postCommand(baseUrl, { name: 'get_scene_summary', args: {} });
  assert.equal(reconnected.status, 200);
  assert.equal((await reconnected.json()).ok, true);
});

test('a replaced connection closing late keeps the session that took over', async (t) => {
  const { companion, port } = await startCompanion();
  t.after(() => companion.close());
  const first = await openEditor(port, 'same-editor');
  const closed = new Promise((resolve) => first.once('close', resolve));
  const pending = companion.registry.routeCommand('get_scene_summary', {}, 'same-editor');
  const rejected = assert.rejects(pending, { code: 'EDITOR_DISCONNECTED' });
  const second = await openEditor(port, 'same-editor');
  t.after(() => second.close());
  await Promise.all([closed, rejected]);
  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.equal(second.readyState, WebSocket.OPEN);
  assert.equal(companion.registry.sessions.size, 1);
});

test('the panel can read errors for malformed or oversized assistant requests', async (t) => {
  const { companion, baseUrl } = await startCompanion();
  t.after(() => companion.close());
  for (const [path, body, status] of [
    ['/assistant/chat', '{bad', 400],
    ['/assistant/probe', JSON.stringify({ model: 'x'.repeat(60_000) }), 413],
  ]) {
    const response = await fetch(baseUrl + path, { method: 'POST', headers: { origin: ORIGIN, authorization: `Bearer ${TOKEN}` }, body });
    assert.equal(response.status, status);
    assert.equal(response.headers.get('access-control-allow-origin'), ORIGIN);
  }
});

test('assistant status is origin-scoped and missing credentials fail without exposing secrets', async (t) => {
  const { companion, baseUrl } = await startCompanion();
  t.after(() => companion.close());

  const status = await fetch(`${baseUrl}/assistant/status`, { headers: { origin: ORIGIN, authorization: `Bearer ${TOKEN}` } });
  assert.equal(status.status, 200);
  const statusBody = await status.json();
  assert.match(statusBody.instructions, /OPENAI_API_KEY/);
  assert.equal(JSON.stringify(statusBody).includes(TOKEN), false);

  const originalKey = process.env.OPENAI_API_KEY;
  delete process.env.OPENAI_API_KEY;
  try {
    const chat = await fetch(`${baseUrl}/assistant/chat`, {
      method: 'POST',
      headers: { origin: ORIGIN, authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        provider: 'openai',
        messages: [{ role: 'user', content: 'hello' }],
      }),
    });
    assert.equal(chat.status, 200);
    const events = (await chat.text()).trim().split('\n').map(JSON.parse);
    assert.equal(events.at(-1).type, 'error');
    assert.equal(events.at(-1).code, 'PROVIDER_NOT_CONFIGURED');
  } finally {
    if (originalKey !== undefined) process.env.OPENAI_API_KEY = originalKey;
  }
});

test('a local program that only writes the right Origin gets no token, socket or provider', async (t) => {
  const { companion, baseUrl, port } = await startCompanion();
  t.after(() => companion.close());
  for (const headers of [{ origin: ORIGIN }, { origin: ORIGIN, authorization: 'Bearer guessed-key-guessed-key-guessed-key' }]) {
    for (const [route, method] of [['status', 'GET'], ['chat', 'POST'], ['probe', 'POST'], ['design', 'POST'], ['scene', 'POST'], ['approvals/x', 'POST']]) {
      const response = await fetch(`${baseUrl}/assistant/${route}`, { method, headers, ...(method === 'POST' ? { body: '{}' } : {}) });
      assert.equal(response.status, 401, route);
      assert.equal((await response.json()).error.code, 'PAIRING_REQUIRED');
    }
  }
  await assert.rejects(new Promise((resolve, reject) => {
    const socket = new WebSocket(`ws://127.0.0.1:${port}/agent/browser`, ['retrovisor.v1', 'key.guessed'], { origin: ORIGIN });
    socket.once('open', resolve);
    socket.once('error', reject);
  }), /401/);
});

test('a browser pairs once with the terminal code and stays paired after a restart', async (t) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'retrovisor-pairing-'));
  t.after(() => fs.rmSync(folder, { recursive: true }));
  const pairingFile = path.join(folder, 'private', 'paired-browsers.json');
  const codes = [];
  const first = await startCompanion({ pairingFile, onPairingCode: (code, reason) => codes.push([code, reason]) });
  const pair = (code, origin = ORIGIN) => fetch(`${first.baseUrl}/agent/pair`, {
    method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify({ code }),
  });
  let key;
  try {
    const code = first.companion.pairing.code;
    assert.equal((await pair(code, 'http://malicious.invalid')).status, 403);
    for (let i = 0; i < 5; i += 1) assert.equal((await pair('AAAA-AAAA')).status, 403);
    assert.equal(codes.at(-1)[1], 'failures');
    assert.equal((await pair(code)).status, 403, 'five failures retire the code');

    const fresh = codes.at(-1)[0];
    const accepted = await pair(fresh.toLowerCase().replace('-', ' '));
    assert.equal(accepted.headers.get('access-control-allow-origin'), ORIGIN);
    ({ key } = await accepted.json());
    assert.ok(key.length >= 32);
    assert.equal((await pair(fresh)).status, 403, 'a code works once');
    assert.equal(fs.readFileSync(pairingFile, 'utf8').includes(key), false);
  } finally {
    await first.companion.close();
  }

  const second = await startCompanion({ pairingFile });
  t.after(() => second.companion.close());
  const headers = { origin: ORIGIN, authorization: `Bearer ${key}` };
  assert.equal((await (await fetch(`${second.baseUrl}/agent/config`, { headers })).json()).paired, true);
  assert.equal((await fetch(`${second.baseUrl}/assistant/status`, { headers })).status, 200);
  // A browser key is not the MCP token.
  assert.equal((await postCommand(second.baseUrl, { name: 'get_application_status', args: {} }, key)).status, 401);
  const socket = await new Promise((resolve, reject) => {
    const opened = new WebSocket(`ws://127.0.0.1:${second.port}/agent/browser`, ['retrovisor.v1', 'key.' + key], { origin: ORIGIN });
    opened.once('open', () => resolve(opened));
    opened.once('error', reject);
  });
  assert.equal(socket.protocol, 'retrovisor.v1');
  socket.close();
});

test('the OpenCode worker receives system paths and none of the keys of this computer', () => {
  const env = workerEnvironment({
    Path: 'C:/bin', HOME: '/home/x', LC_ALL: 'es_ES.UTF-8', HTTPS_PROXY: 'http://proxy', APPDATA: 'C:/data',
    GITHUB_TOKEN: 'a', AWS_SECRET_ACCESS_KEY: 'b', ANTHROPIC_API_KEY: 'c', DEEPSEEK_API_KEY: 'd', HF_TOKEN: 'e',
    OPENAI_API_KEY: 'f', XAI_API_KEY: 'g', RETROVISOR_AGENT_TOKEN: 'h', npm_config_token: 'i', NODE_OPTIONS: '--require x',
  });
  assert.deepEqual(Object.keys(env).sort(), ['APPDATA', 'HOME', 'HTTPS_PROXY', 'LC_ALL', 'Path']);
});
