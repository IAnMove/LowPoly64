// A live test using the logged-in OpenCode CLI. Only the editor's MCP is enabled.
// No project files, coaching, demonstration calls or automatic argument fixes.
import { MAX_SET_REJECTIONS, FLASH_MODEL, launchFlash } from '../server/agent/opencode-flash.js';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from '@playwright/test';
import { startSetTrial, finishSetTrial } from './flash-trial.mjs';
import { createServer } from 'vite';
import { createCompanionServer } from '../server/agent/companion.js';

const model = FLASH_MODEL;
const profile = process.env.RETROVISOR_MCP_PROFILE || 'scene';
const variant = process.env.RETROVISOR_FLASH_VARIANT || 'low';
const maxObjectCalls = Number(process.env.RETROVISOR_FLASH_MAX_OBJECT_CALLS ?? 0);
if (!Number.isSafeInteger(maxObjectCalls) || maxObjectCalls < 0) throw Error('Expected a non-negative object call limit.');
if(!['low','quick'].includes(variant))throw Error('Unknown Flash variant');
if (!['full', 'scene', 'psx', 'actor', 'set', 'object'].includes(profile)) throw Error('Unknown MCP profile');
const prompt = process.argv.slice(2).join(' ') ||
  'Conéctate por MCP a Retrovisor y crea tú solo, desde cero, una escena 3D original de un campamento en un bosque al anochecer, estilo Nintendo 64. No uses plantillas ni modelos prefabricados. Toma tú todas las decisiones artísticas. Deja la escena creada en el editor.';
const output = 'artifacts/deepseek-flash/' + new Date().toISOString().replace(/[:.]/g, '-');
await fs.mkdir(output, { recursive: true });
const cwd = await fs.mkdtemp(path.join(os.tmpdir(), 'retrovisor-flash-'));
const port = 41000 + Math.floor(Math.random() * 4000);
const origin = 'http://127.0.0.1:' + port;
const token = randomBytes(32).toString('base64url');
const companion = createCompanionServer({ port: 0, token, allowedOrigins: [origin],
  heartbeatTimeoutMs: 180000, commandTimeoutMs: 90000, objectBrief:profile==='object' ? prompt : undefined,
  // A model can return to an earlier draft. Capture the precise program
  // chosen on commit, rather than assuming edits formed a single chain.
  onObjectPlan: profile==='object' ? ({design,program,assisted}) => { log.objectSource={name:design.name,program,assisted}; } : undefined,
});
let server, browser, page;
const log = { model, prompt, profile, variant, started: new Date().toISOString(), calls: [], events: [] };
const clean = s => s.replaceAll(token, '[redacted]').replace(/Bearer [\w.-]+/gi, 'Bearer [redacted]');
let saving = Promise.resolve();
const save = () => saving = saving.then(() => fs.writeFile(output + '/run.json', clean(JSON.stringify(log, null, 2))));
console.log(model, output);

async function run(url) {
  const child = launchFlash({ url, token, prompt, cwd, variant: log.variant });
  const finished = new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('close', resolve);
  });
  const timer = setTimeout(() => { log.timeout = true; child.kill(); }, 30 * 60 * 1000);
  let err = '', rejected = 0, objectCalls = 0;
  child.stderr.on('data', b => { err = (err + b.toString()).slice(-2000); });
  createInterface({ input: child.stdout }).on('line', line => {
    let e;
    try { e = JSON.parse(line); } catch { return; }
    const p = e.part || {};
    const event = { type: e.type, at: new Date().toISOString() };
    if (e.type === 'tool_use') {
      Object.assign(event, { tool: p.tool, status: p.state?.status, error: p.state?.error?.slice(0, 600),
        input: p.tool?.startsWith('retrovisor_') ? p.state?.input : undefined });
    } else if (e.type === 'text') event.text = p.text;
    else if (e.type === 'step_finish') Object.assign(event, { tokens: p.tokens, reason: p.reason });
    else if (e.type === 'error') event.error = (e.error?.data?.message || e.error?.name || 'CLI error').slice(0, 600);
    else return;
    log.events.push(event);
    if (profile === 'set' && event.tool === 'retrovisor_compose_set' && event.status === 'error'
        && !log.calls.some(c=>c.ok) && ++rejected >= MAX_SET_REJECTIONS) {
      log.limited = true;
      child.kill();
    }
    if (profile === 'object' && maxObjectCalls && event.tool === 'retrovisor_make_object' &&
        ['completed','error'].includes(event.status) && ++objectCalls >= maxObjectCalls &&
        !log.calls.some(c=>c.name==='commit_object'&&c.ok)) {
      log.limited = true;
      child.kill();
    }
    if (event.error || event.text) console.log(clean(String(event.error || event.text).slice(0, 320)));
    void save();
  });
  try {
    log.exit = await finished;
    if (log.limited) throw Error(profile==='object' ? 'Stopped after '+maxObjectCalls+' object calls.'
      : 'Stopped after '+MAX_SET_REJECTIONS+' rejected plans.');
    if (log.timeout || log.exit || !log.events.length)
      throw Error(log.timeout ? 'Time limit reached' : clean(err.slice(-650)) || 'OpenCode stopped');
  } finally { clearTimeout(timer); }
}

async function record() {
  // Read only after the model has finished. Never send this audit to the model.
  const read = companion.registry.routeCommand.bind(companion.registry);
  const scene = await read('serialize_scene', { detail: 'full' });
  const json = scene.artifacts?.find(a => a.mimeType === 'application/json')?.data ||
    await page.evaluate(async () => (await import('/src/modules/viewport/persistence.js')).serializeScene());
  if (json) await fs.writeFile(output + '/scene.json', typeof json === 'string' ? json : JSON.stringify(json, null, 2));
  const viewport = await read('capture_viewport', { format: 'png', max_width: 1600, max_height: 1050 });
  const image = viewport.artifacts?.find(a => a.kind === 'image')?.data || viewport.data?.data;
  if (image) await fs.writeFile(output + '/viewport.png', Buffer.from(image, 'base64'));
  const audit = await page.evaluate(async () => {
    const group = window.__LOWPOLY64_STATE__.userObjects;
    const stats = { objects: group.children.length, meshes: 0, triangles: 0 };
    group.traverse(n => {
      if (!n.isMesh) return;
      stats.meshes++;
      stats.triangles += Math.floor((n.geometry.index?.count ?? n.geometry.attributes.position.count) / 3);
    });
    if (!stats.meshes) return { stats };
    const { glbArtifact } = await import('/src/modules/agent/glb-artifact.js');
    return { stats, glb: (await glbArtifact(group, 'scene')).data };
  });
  log.stats = audit.stats;
  if (audit.glb) await fs.writeFile(output + '/scene.glb', Buffer.from(audit.glb, 'base64'));
  console.log('Editor', log.stats, 'scene', !!json, 'viewport', !!image);
  if (!json || !audit.glb || !log.calls.length || log.events.some(e => e.type === 'error')) process.exitCode = 1;
}

const route = companion.registry.routeCommand.bind(companion.registry);
let trialStarted=false;
try {
  if(profile==='set'){
    startSetTrial(output,log,MAX_SET_REJECTIONS);
    trialStarted=true;
  }
  const { port: mcpPort } = await companion.listen();
  companion.server.on('request', req => {
    if (req.url.startsWith('/mcp') && !log.connected) {
      log.connected = new Date().toISOString();
      console.log('OpenCode connected to MCP', profile);
      void save();
    }
  });
  const url = 'http://127.0.0.1:' + mcpPort;
  server = await createServer({
    logLevel: 'error',
    define: { 'import.meta.env.VITE_RETROVISOR_AGENT_URL': JSON.stringify(url + '/agent/config') },
    server: { host: '127.0.0.1', port, strictPort: true, hmr: false },
  });
  await server.listen();
  browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH || undefined, timeout: 180000,
    args: ['--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'],
  });
  page = await browser.newPage({ viewport: { width: 1390, height: 860 } });
  page.on('pageerror', e => console.error(clean(e.message.slice(0, 200))));
  server.httpServer.keepAliveTimeout = 60000;
  await page.addInitScript((key) => localStorage.setItem('retrovisor.companion.key.v1', key), companion.config.token);
  await page.goto(origin, { timeout: 180000 });
  await page.waitForFunction(() => window.__LOWPOLY64_READY__, null, { timeout: 240000, polling: 300 });
  // Avoid continuous full-rate software rendering while waiting on remote inference.
  // Explicit MCP previews, captures and the GLB exporter render independently.
  await page.evaluate(() => {
    const request = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = callback => window.setTimeout(() => request(callback), 300);
    window.cancelAnimationFrame = id => window.clearTimeout(id);
  });
  for (let i = 0; i < 150 && companion.registry.sessions.size !== 1; i++) await delay(100);
  log.initialObjects = await page.evaluate(() => window.__LOWPOLY64_STATE__.userObjects.children.length);
  if (companion.registry.sessions.size !== 1 || log.initialObjects !== 0) throw Error('Expected a single empty editor');
  console.log('Ready. Empty editor, starting OpenCode.');
  companion.registry.routeCommand = async (name, args, ...rest) => {
    const row = { name, args, at: new Date().toISOString() };
    log.calls.push(row);
    console.log('MCP', log.calls.length, name);
    const result = await route(name, args, ...rest);
    Object.assign(row, { ok: result.ok, error: result.error });
    void save();
    return result;
  };
  await save();
  try { await run(url + '/mcp?profile=' + profile); }
  finally {
    companion.registry.routeCommand = route;
    await record();
  }
} catch (e) {
  log.error = clean(e.message.slice(0, 650));
  console.error(log.error);
  process.exitCode = 1;
} finally {
  log.finished = new Date().toISOString();
  await save();
  await browser?.close();
  await server?.close();
  await companion.close();
  await fs.rmdir(cwd).catch(() => {});
  if(trialStarted){
    const report=finishSetTrial(output);
    console.log('Set trial',report.status,report.source,report.attempts,'attempts',report.usage.total,'tokens');
    if(!report.planHash)process.exitCode=1;
  }
}
