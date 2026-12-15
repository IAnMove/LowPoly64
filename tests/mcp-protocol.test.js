import assert from 'node:assert/strict';
import test from 'node:test';
import WebSocket from 'ws';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { createCompanionServer } from '../server/agent/companion.js';

const TOKEN = 'mcp-test-token-with-enough-entropy-123456';
const ORIGIN = 'http://127.0.0.1:5173';

async function testRig(t, profile = 'full') {
  const companion = createCompanionServer({
    host: '127.0.0.1',
    port: 0,
    token: TOKEN,
    allowedOrigins: [ORIGIN],
    commandTimeoutMs: 1_000,
  });
  const address = await companion.listen();
  const editor = new WebSocket(
    `ws://127.0.0.1:${address.port}/agent/browser?token=${encodeURIComponent(TOKEN)}`,
    { origin: ORIGIN },
  );
  await new Promise((resolve, reject) => {
    editor.once('open', resolve);
    editor.once('error', reject);
  });
  editor.send(JSON.stringify({ type: 'hello', sessionId: 'mcp-editor', visible: true }));
  await new Promise((resolve) => {
    const listener = (raw) => {
      if (JSON.parse(raw.toString()).type === 'hello_ack') {
        editor.off('message', listener);
        resolve();
      }
    };
    editor.on('message', listener);
  });
  editor.on('message', (raw) => {
    const message = JSON.parse(raw.toString());
    if (message.type !== 'command') return;
    const data = message.name === 'preview_object'
      ? { previewId: 'preview_12345678', baseCenter: [7, 0, -2], size: [2, 3, 4], triangles: 24, issues: [] }
      : message.name === 'commit_object'
      ? { id: 'rv_12345678', name: 'pair', totalParts: 2 }
      : message.name === 'capture_viewport'
      ? {
        mimeType: 'image/png',
        width: 1,
        height: 1,
        data: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB',
      }
      : { ready: true, echoed: message.args };
    editor.send(JSON.stringify({
      type: 'command_result',
      requestId: message.requestId,
      result: {
        ok: true,
        command: message.name,
        changedIds: [],
        warnings: [],
        data,
        scene: { objectCount: 0 },
      },
    }));
  });

  const transport = new StreamableHTTPClientTransport(
    new URL(`http://127.0.0.1:${address.port}/mcp` + (profile === 'full' ? '' : '?profile=' + profile)),
    { requestInit: { headers: { authorization: `Bearer ${TOKEN}` } } },
  );
  const client = new Client({ name: 'retrovisor-test-client', version: '1.0.0' });
  await client.connect(transport);
  t.after(async () => {
    await client.close();
    editor.close();
    await companion.close();
  });
  return client;
}

test('object MCP retains bad lines across transports and only publishes valid, original designs', async (t) => {
  const client = await testRig(t,'object');
  const tool = 'make_object';
  const ask = (args) => client.callTool({name:tool, arguments:args});
  assert.deepEqual((await client.listTools()).tools.map((t) => t.name),[tool]);
  const first = await ask({ name:'Cazo', program:'pot=cone(1,2,1)\nrim=band(pot,.8,.2)' });
  const result = first.structuredContent.data;
  assert.equal(result.line,2);
  assert.equal(result.inserted,false);
  const review = (await ask({draft:result.draft,replace:[{line:2,text:'rim=band(pot,.2,.3)'}],review:true})).structuredContent.data;
  assert.equal(review.pieces,2);
  assert.equal(review.inserted,false);
  assert.equal(review.centers,undefined);
  const detailed = (await ask({draft:review.draft,review:true,centers:true})).structuredContent.data;
  assert.equal(detailed.centers[0][0],'pot');
  const second = await ask({draft:detailed.draft,accept:true});
  assert.equal(second.structuredContent.data.inserted,true);
  assert.equal((await ask({draft:detailed.draft})).isError,true);
  assert.equal((await ask({program:'build(windmill)'})).isError,true);
  assert.equal((await ask({program:'x=box(1,1,1)',url:'https://example.invalid'})).isError,true);
  assert.equal((await client.callTool({name:'commit_object',arguments:{}})).isError,true);
});

test('scene MCP exposes a short catalog, validates shape batches and restricts other calls', async t => {
  const client = await testRig(t, 'scene');
  const { tools } = await client.listTools();
  assert.equal(tools.length, 14);
  for (const name of ['set_camera', 'set_lighting', 'add_terrain', 'review_scene', 'polish_scene'])
    assert.ok(tools.some(t => t.name === name));
  assert.ok(tools.some(tool => tool.name === 'place_parts' && !tool.annotations.readOnlyHint));
  assert.ok(!tools.some(tool => tool.name === 'add_template'));
  const args = { name: 'pair', parts: [
    { shape: 'box', size: [2, 3, 4], at: [6, 1.5, -2], color: '#abc' },
  ], copies: [[2, 0, 0]] };
  const result = await client.callTool({ name: 'place_parts', arguments: args });
  assert.equal(result.isError, false);
  assert.equal(result.structuredContent.command, 'place_parts');
  assert.equal(result.structuredContent.data.totalParts, 2);
  for (const invalid of [
    { ...args, copies: [[0, 0, 0]] }, { ...args, copies: [[500, 0, 0]] },
    { ...args, parts: Array(49).fill(args.parts[0]) }, { ...args, code: 'x' },
    { ...args, parts: [{ ...args.parts[0], size: [0, 1, 1] }] },
  ]) {
    const rejected = await client.callTool({ name: 'place_parts', arguments: invalid });
    assert.equal(rejected.isError, true);
    assert.equal(rejected.structuredContent.error.code, 'VALIDATION_ERROR');
  }
  const blocked = await client.callTool({ name: 'add_template', arguments: { template_id: 'sample' } });
  assert.equal(blocked.structuredContent.error.code, 'UNKNOWN_COMMAND');
});

test('MCP initialize and tools/list expose the shared scene and character catalog', async (t) => {
  const client = await testRig(t);
  const tools = await client.listTools();
  assert.equal(tools.tools.length, 40);
  assert.equal(tools.tools.find(tool => tool.name === 'preview_object').annotations.readOnlyHint, true);
  assert.equal(tools.tools.find(tool => tool.name === 'commit_object').annotations.readOnlyHint, false);
  assert.ok(tools.tools.every((tool) => tool.inputSchema.additionalProperties === false));
  assert.equal(tools.tools.find((tool) => tool.name === 'delete_objects').annotations.destructiveHint, true);
});

test('MCP tools/call routes successful calls and rejects invalid/destructive input', async (t) => {
  const client = await testRig(t);
  const status = await client.callTool({ name: 'get_application_status', arguments: {} });
  assert.equal(status.isError, false);
  assert.equal(status.structuredContent.ok, true);

  const invalid = await client.callTool({
    name: 'update_object_transform',
    arguments: { id: 'not-stable', position: [0, 0, 0] },
  });
  assert.equal(invalid.isError, true);
  assert.equal(invalid.structuredContent.error.code, 'VALIDATION_ERROR');

  const destructive = await client.callTool({
    name: 'delete_objects',
    arguments: { ids: ['rv_12345678'], confirm: false },
  });
  assert.equal(destructive.isError, true);
  assert.equal(destructive.structuredContent.error.code, 'CONFIRMATION_REQUIRED');

  const capture = await client.callTool({
    name: 'capture_viewport',
    arguments: { max_width: 64, max_height: 64, format: 'png' },
  });
  assert.equal(capture.content[0].type, 'image');
  assert.equal(capture.content[0].mimeType, 'image/png');
});

test('MCP reports NO_ACTIVE_EDITOR when no Retrovisor tab is connected', async (t) => {
  const companion = createCompanionServer({
    host: '127.0.0.1',
    port: 0,
    token: TOKEN,
    allowedOrigins: [ORIGIN],
  });
  const address = await companion.listen();
  const transport = new StreamableHTTPClientTransport(
    new URL(`http://127.0.0.1:${address.port}/mcp`),
    { requestInit: { headers: { authorization: `Bearer ${TOKEN}` } } },
  );
  const client = new Client({ name: 'no-editor-test', version: '1.0.0' });
  await client.connect(transport);
  t.after(async () => {
    await client.close();
    await companion.close();
  });
  const result = await client.callTool({ name: 'get_application_status', arguments: {} });
  assert.equal(result.isError, true);
  assert.equal(result.structuredContent.error.code, 'NO_ACTIVE_EDITOR');
});

test('STDIO adapter initializes and forwards a real tools/call to the companion', async (t) => {
  const companion = createCompanionServer({
    host: '127.0.0.1',
    port: 0,
    token: TOKEN,
    allowedOrigins: [ORIGIN],
    // The test editor has no heartbeat loop while the child process starts.
    heartbeatTimeoutMs: 120_000,
    commandTimeoutMs: 10_000,
  });
  const address = await companion.listen();
  const editor = new WebSocket(
    `ws://127.0.0.1:${address.port}/agent/browser?token=${encodeURIComponent(TOKEN)}`,
    { origin: ORIGIN },
  );
  await new Promise((resolve, reject) => {
    editor.once('open', resolve);
    editor.once('error', reject);
  });
  editor.send(JSON.stringify({ type: 'hello', sessionId: 'stdio-editor', visible: true }));
  await new Promise((resolve) => {
    const listener = (raw) => {
      if (JSON.parse(raw.toString()).type === 'hello_ack') {
        editor.off('message', listener);
        resolve();
      }
    };
    editor.on('message', listener);
  });
  editor.on('message', (raw) => {
    const message = JSON.parse(raw.toString());
    if (message.type === 'command') {
      editor.send(JSON.stringify({
        type: 'command_result',
        requestId: message.requestId,
        result: {
          ok: true,
          command: message.name,
          changedIds: [],
          warnings: [],
          data: { objectCount: 3 },
          scene: { objectCount: 3 },
        },
      }));
    }
  });
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: ['server/agent/mcp-stdio.js'],
    cwd: process.cwd(),
    env: {
      ...process.env,
      RETROVISOR_AGENT_HOST: '127.0.0.1',
      RETROVISOR_AGENT_PORT: String(address.port),
      RETROVISOR_AGENT_TOKEN: TOKEN,
    },
    stderr: 'pipe',
  });
  const client = new Client({ name: 'stdio-real-client', version: '1.0.0' });
  await client.connect(transport);
  t.after(async () => {
    await client.close();
    editor.close();
    await companion.close();
  });
  assert.equal((await client.listTools()).tools.length, 40);
  const summary = await client.callTool({ name: 'get_scene_summary', arguments: {} });
  assert.equal(summary.isError, false, JSON.stringify(summary.structuredContent.error));
  assert.equal(summary.structuredContent.data.objectCount, 3);
});
