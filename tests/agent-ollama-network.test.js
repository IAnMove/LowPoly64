import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import { createCompanionServer } from '../server/agent/companion.js';
import { getProviderConfig, getProviderCapabilities } from '../server/agent/provider-client.js';
import { normalizeOllamaEndpoint } from '../src/modules/agent/ollama-endpoint.js';

test('Ollama accepts private IPs, loopback and explicit ports without changing other providers', () => {
  for (const [input, expected] of [
    [' 192.168.1.23 ', 'http://192.168.1.23:11434'],
    ['10.0.0.1:12345', 'http://10.0.0.1:12345'],
    ['https://172.31.0.5:9443/', 'https://172.31.0.5:9443'],
    ['100.67.9.4', 'http://100.67.9.4:11434'],
    ['localhost', 'http://localhost:11434'],
    ['[fd00::3]', 'http://[fd00::3]:11434'],
    ['http://[::1]:11434', 'http://[::1]:11434'],
  ]) {
    assert.equal(normalizeOllamaEndpoint(input), expected);
    assert.equal(getProviderConfig('ollama', 'qwen', input).baseUrl, expected);
  }
  for (const input of [
    'file:///etc/hosts', 'http://user:pass@10.0.0.1', 'https://192.168.1.1?key=x',
    '127.0.0.1:0', '127.0.0.1:65536', '10.0.0.999', '10.0.0.1/api/chat', 'localhost#x',
    '192.168.0.1.example.org', '169.254.169.254', '8.8.8.8', '172.32.0.1', '[::ffff:7f00:1]', {},
  ]) assert.throws(() => getProviderConfig('ollama', 'qwen', input), { code: 'INVALID_PROVIDER_URL' });
  for (const other of ['openai', 'xai', 'lmstudio']) {
    assert.throws(() => getProviderConfig(other, 'qwen', '192.168.1.23'), { code: 'INVALID_PROVIDER_URL' });
  }
});

test('model listing, probe and chat use the same Ollama endpoint and never follow redirects', async t => {
  const origin = 'http://127.0.0.1:5176';
  const companion = createCompanionServer({ port: 0, allowedOrigins: [origin] });
  const { port } = await companion.listen();
  t.after(() => companion.close());
  const calls = [];
  let redirect = false;
  const ollama = http.createServer(async (req, res) => {
    let data = '';
    for await (const chunk of req) data += chunk;
    const body = data ? JSON.parse(data) : {};
    calls.push({ path: req.url, body, auth: req.headers.authorization });
    if (redirect && req.url === '/api/tags') {
      res.writeHead(302, { location: '/elsewhere' }).end();
      return;
    }
    res.setHeader('content-type', 'application/json');
    if (req.url === '/api/tags') return res.end(JSON.stringify({ models: [{ name: 'first' }, { name: 'qwen' }] }));
    const message = body.stream
      ? { role: 'assistant', content: 'Servidor de prueba' }
      : { role: 'assistant', tool_calls: [{ function: { name: 'retrovisor_probe_echo', arguments: { value: 'ok' } } }] };
    res.end(JSON.stringify({ message, done: true }));
  });
  await new Promise(resolve => ollama.listen(0, '127.0.0.1', resolve));
  t.after(() => { ollama.closeAllConnections(); ollama.close(); });
  const baseUrl = 'http://127.0.0.1:' + ollama.address().port;
  const post = (route, options) => fetch('http://127.0.0.1:' + port + '/assistant/' + route, {
    method: 'POST', headers: { origin, authorization: 'Bearer ' + companion.config.token, 'content-type': 'application/json' },
    body: JSON.stringify({ provider: 'ollama', baseUrl, ...options }),
  });
  const bad = await post('probe', { baseUrl: 'invalid' });
  assert.equal(bad.status, 400);
  assert.equal((await bad.json()).error.code, 'INVALID_PROVIDER_URL');
  const probe = await (await post('probe', { model: 'qwen', checks: ['connection', 'tools'] })).json();
  assert.equal(probe.endpoint, baseUrl);
  assert.equal(probe.capabilities.tools, true);
  const listing = await (await post('probe', { checks: ['connection'], model: 'qwen' })).json();
  assert.deepEqual(listing.checks.connection.models, ['first', 'qwen']);
  assert.equal(getProviderCapabilities('ollama', 'qwen', baseUrl).tools, true);
  assert.equal(getProviderCapabilities('ollama', 'qwen', '192.168.7.7').tools, null);
  const messages = [{ role: 'user', content: 'Hola' }];
  const untested = await (await post('chat', { model: 'qwen', messages, baseUrl: '192.168.7.7' })).text();
  assert.match(untested, /PROVIDER_PROBE_REQUIRED/);
  const chat = await (await post('chat', { model: 'qwen', messages })).text();
  assert.match(chat, /Servidor de prueba/);
  assert.ok(calls.some(call => call.body.stream && call.body.model === 'qwen'));
  assert.ok(calls.every(call => !call.auth && ['/api/tags', '/api/chat'].includes(call.path)));
  redirect = true;
  const redirected = await (await post('probe', { checks: ['connection'] })).json();
  assert.equal(redirected.ok, false);
  assert.equal(calls.at(-1).path, '/api/tags');
});
