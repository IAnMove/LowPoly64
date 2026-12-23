// Run an isolated Retrovisor editor and pass Ollama's tool calls to the
// real MCP endpoint. No application agent, scene scaffolding or argument repair.
// Run: node scripts/test-deepseek-mcp.mjs [creative brief]
// MCP_MODEL and OLLAMA_BASE_URL select the backend. MCP_TRANSPORT_MODE
// defaults to native. The other modes are separate protocol diagnostics.
import { randomBytes } from 'node:crypto';
import fs from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';
import { createCompanionServer } from '../server/agent/companion.js';
import { normalizeOllamaEndpoint } from '../src/modules/agent/ollama-endpoint.js';

const model = process.env.MCP_MODEL || 'deepseek-r1:1.5b';
const mode = process.env.MCP_TRANSPORT_MODE || 'native';
if (!['native', 'manifest', 'rpc', 'schema', 'chat-schema', 'bare', 'compact'].includes(mode))
  throw Error('Invalid MCP_TRANSPORT_MODE');
const typed = ['schema', 'chat-schema', 'bare', 'compact'].includes(mode);
const endpoint = normalizeOllamaEndpoint(process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434');
const prompt =
  process.argv.slice(2).join(' ') ||
  'Conéctate por MCP a Retrovisor y crea tú solo, desde cero, una escena 3D original de un campamento en un bosque al anochecer, estilo Nintendo 64. No uses plantillas ni modelos prefabricados. Toma tú todas las decisiones artísticas. Deja la escena creada en el editor.';
const runId = new Date().toISOString().replace(/[:.]/g, '-');
const output = 'artifacts/deepseek-mcp/' + runId;
await fs.mkdir(output, { recursive: true });
const log = { model, prompt, started: new Date().toISOString(), turns: [], calls: [] };
const save = () => fs.writeFile(output + '/run.json', JSON.stringify(log, null, 2));
console.log('Output:', output);
const port = 41000 + Math.floor(Math.random() * 4000);
const origin = 'http://127.0.0.1:' + port;
const token = randomBytes(32).toString('base64url');
const companion = createCompanionServer({ port: 0, token, allowedOrigins: [origin], heartbeatTimeoutMs: 120000 });
const client = new Client({ name: 'ollama-mcp-trial', version: '1.0.0' });
let browser,
  server,
  page,
  connected = false;
const count = () => page.evaluate(() => window.__LOWPOLY64_STATE__.userObjects.children.length);
async function ollama(path, params) {
  const response = await fetch(endpoint + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    redirect: 'error',
    signal: AbortSignal.timeout(360000),
    body: JSON.stringify({ model, ...params }),
  });
  const body = await response.json();
  if (!response.ok) throw Error(body.error || 'Ollama ' + response.status);
  return body;
}
async function call(name, args) {
  const result = await client.callTool({ name, arguments: args }, undefined, { timeout: 90000 });
  const content = result.content
    .filter((c) => c.type === 'text')
    .map((c) => c.text)
    .join('\n');
  return { result, content };
}
async function record() {
  // Audit calls are read-only, after the model stops, and never sent to it.
  log.objects = await count();
  log.finished = new Date().toISOString();
  await save();
  const scene = await call('serialize_scene', { detail: 'full' });
  const resource = scene.result.content.find(
    (c) => c.type === 'resource' && c.resource.mimeType === 'application/json',
  )?.resource;
  if (!resource?.text) throw Error('Full scene unavailable');
  await fs.writeFile(output + '/scene.json', resource.text);
  const picture = await call('capture_viewport', { format: 'png', max_width: 1600, max_height: 1050 });
  const image = picture.result.content.find((c) => c.type === 'image');
  if (image) await fs.writeFile(output + '/viewport.png', Buffer.from(image.data, 'base64'));
  console.log('End:', log.stop, log.calls.length, 'model calls,', log.objects, 'objects');
}
// The only restriction here is the wire format. All 35 server tool names and
// a normal reply are possible. The model supplies the argument object itself.
async function rpcTurn(messages, tools, options) {
  const object = (properties) => ({
    type: 'object',
    properties,
    required: Object.keys(properties),
    additionalProperties: false,
  });
  // Project wire types only. Ollama cannot compile the recursive references
  // and patterns in this catalog. The server still checks each original schema.
  function wireType(schema, level = 0) {
    if (level > 4 || schema.$ref) return {};
    if (schema.anyOf) return { anyOf: schema.anyOf.map((s) => wireType(s, level + 1)) };
    if (schema.oneOf) return { oneOf: schema.oneOf.map((s) => wireType(s, level + 1)) };
    if (schema.enum) return { enum: schema.enum };
    if (schema.type === 'array') return { type: 'array', items: wireType(schema.items || {}, level + 1) };
    if (schema.type === 'object' && schema.properties) {
      const entries = Object.entries(schema.properties).map(([k, v]) => [k, wireType(v, level + 1)]);
      return {
        type: 'object',
        properties: Object.fromEntries(entries),
        required: schema.required || [],
        additionalProperties: schema.additionalProperties !== false,
      };
    }
    return typeof schema.type === 'string' ? { type: schema.type } : {};
  }
  const choices = typed
    ? tools.map((t) => object({ name: { const: t.function.name }, arguments: wireType(t.function.parameters) }))
    : [
        object({
          name: { type: 'string', enum: tools.map((t) => t.function.name) },
          arguments: { type: 'object', additionalProperties: true },
        }),
      ];
  const format = { oneOf: [...choices, object({ answer: { type: 'string' } })] };
  let transcript = '<｜begin▁of▁sentence｜>';
  for (const msg of messages) {
    if (msg.role === 'system') transcript += msg.content;
    if (msg.role === 'user') transcript += '<｜User｜>' + msg.content;
    if (msg.role === 'assistant')
      transcript += '<｜Assistant｜>' + JSON.stringify(msg.tool_calls[0].function) + '<｜end▁of▁sentence｜>';
    if (msg.role === 'tool')
      transcript +=
        '<｜tool▁outputs▁begin｜><｜tool▁output▁begin｜>' +
        msg.content +
        '<｜tool▁output▁end｜><｜tool▁outputs▁end｜>';
  }
  const response =
    mode === 'chat-schema'
      ? await ollama('/api/chat', {
          messages: messages.map((m) =>
            m.role === 'assistant' ? { role: 'assistant', content: JSON.stringify(m.tool_calls[0].function) } : m,
          ),
          format,
          think: true,
          stream: false,
          options,
        })
      : await ollama('/api/generate', {
          raw: true,
          prompt: transcript + '<｜Assistant｜><think>\n\n</think>\n\n',
          format,
          stream: false,
          options,
        });
  if (mode === 'chat-schema') response.response = response.message.content;
  let value;
  try {
    value = JSON.parse(response.response);
  } catch {
    return { ...response, message: { content: response.response } };
  }
  return {
    ...response,
    message: { content: value.answer || '', tool_calls: value.name ? [{ function: value }] : [] },
  };
}
async function run(catalog, instructions) {
  const tools = catalog.map(({ name, description, inputSchema }) => ({
    type: 'function',
    function: { name, description, parameters: inputSchema },
  }));
  const messages = [];
  // Some Ollama templates serialize previous tool calls but drop tools/list.
  // Forward the server's verbatim list in the system message in that case.
  const exposed = typed ? catalog.map(({ name, description }) => ({ name, description })) : catalog;
  const compact = catalog.map(({ name, description, inputSchema }) => ({
    name,
    description,
    arguments: Object.keys(inputSchema.properties || {}),
  }));
  const system =
    mode === 'compact'
      ? JSON.stringify({ tools: compact })
      : mode === 'bare'
        ? JSON.stringify({ tools: catalog })
        : mode === 'native'
          ? instructions
          : instructions + '\n' + JSON.stringify({ tools: exposed });
  if (system) messages.push({ role: 'system', content: system });
  messages.push({ role: 'user', content: prompt });
  const options = { num_ctx: 24576, num_predict: 4096, temperature: mode === 'compact' ? 0.7 : 0.3, seed: 42 };
  log.options = options;
  log.mode = mode;
  await save();
  for (let turn = 0; turn < 48; turn++) {
    const before = Date.now();
    const response =
      typed || mode === 'rpc'
        ? await rpcTurn(messages, tools, options)
        : await ollama('/api/chat', { messages, tools, stream: false, options });
    const answer = response.message;
    const calls = answer.tool_calls || [];
    const event = {
      turn: turn + 1,
      ms: Date.now() - before,
      input: response.prompt_eval_count,
      output: response.eval_count,
      finish: response.done_reason,
      toolCalls: calls.length,
      contentLength: answer.content?.length || 0,
    };
    log.turns.push(event);
    console.log('Turn', JSON.stringify(event));
    await save();
    if (!calls.length) {
      log.stop = response.done_reason === 'length' ? 'token limit' : 'model stopped';
      log.answer = (answer.content || '')
        .split('</think>')
        .at(-1)
        .replace(/<think>[\s\S]*/, '')
        .trim()
        .slice(0, 5000);
      return;
    }
    messages.push({ role: 'assistant', content: answer.content || '', tool_calls: calls });
    for (const action of calls) {
      const { name, arguments: args } = action.function;
      const { result, content } = await call(name, args);
      const row = {
        turn: turn + 1,
        name,
        args,
        ok: !result.isError,
        objects: await count(),
        result: result.structuredContent || content,
      };
      log.calls.push(row);
      console.log(' ', name, JSON.stringify(args).slice(0, 250), row.ok ? 'OK' : 'ERROR', row.objects);
      await save();
      messages.push({ role: 'tool', tool_name: name, content });
      if (log.calls.length >= 80) {
        log.stop = 'call limit';
        return;
      }
    }
    const recent = log.calls.slice(-4);
    if (
      recent.length === 4 &&
      recent.every(
        (r) =>
          r.objects === recent[0].objects &&
          r.name === recent[0].name &&
          JSON.stringify(r.args) === JSON.stringify(recent[0].args),
      )
    ) {
      log.stop = 'four identical calls without progress';
      return;
    }
  }
  log.stop = 'turn limit';
}

try {
  const info = await ollama('/api/show', {});
  log.capabilities = info.capabilities;
  const address = await companion.listen();
  const url = 'http://127.0.0.1:' + address.port;
  server = await createServer({
    logLevel: 'error',
    define: { 'import.meta.env.VITE_RETROVISOR_AGENT_URL': JSON.stringify(url + '/agent/config') },
    server: { host: '127.0.0.1', port, strictPort: true, hmr: false },
  });
  await server.listen();
  browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH || undefined,
    args: ['--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'],
  });
  page = await browser.newPage({ viewport: { width: 1580, height: 1000 } });
  page.on('pageerror', (e) => console.error('Editor:', e.message.slice(0, 180)));
  await page.addInitScript((key) => localStorage.setItem('retrovisor.companion.key.v1', key), companion.config.token);
  await page.goto(origin, { timeout: 60000 });
  await page.waitForFunction(() => window.__LOWPOLY64_READY__, null, { timeout: 60000 });
  for (let i = 0; i < 150 && companion.registry.sessions.size !== 1; i++) await delay(100);
  if (companion.registry.sessions.size !== 1 || (await count()) !== 0)
    throw Error('Expected a single empty editor');
  await client.connect(
    new StreamableHTTPClientTransport(new URL(url + '/mcp'), {
      requestInit: { headers: { Authorization: 'Bearer ' + token } },
    }),
  );
  const { tools } = await client.listTools();
  const instructions = client.getInstructions();
  log.server = client.getServerVersion();
  log.tools = tools.map((t) => t.name);
  log.initialObjects = await count();
  await fs.writeFile(output + '/mcp.json', JSON.stringify({ instructions, tools }, null, 2));
  connected = true;
  console.log('Connected', log.server, tools.length, 'MCP tools, empty editor');
  await run(tools, instructions);
} catch (e) {
  log.stop = 'error';
  log.error = e.message.slice(0, 500);
  console.error(log.error);
  process.exitCode = 1;
} finally {
  try {
    if (connected) await record();
  } finally {
    await save();
    await client.close().catch(() => {});
    await browser?.close();
    await server?.close();
    await companion.close();
  }
}
