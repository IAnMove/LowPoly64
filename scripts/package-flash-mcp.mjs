// Package an existing trial without invoking any model or changing the scene.
import { chromium } from '@playwright/test';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'vite';
import JSZip from 'jszip';

const dir = process.argv[2];
if (!dir) throw Error('Usage: node scripts/package-flash-mcp.mjs artifacts/deepseek-flash/<run> [x y z]');
const view = process.argv.length === 6 ? process.argv.slice(3).map(Number) : [0.57, 0.6, 1];
if (!view.every(Number.isFinite) || !Math.hypot(...view)) throw Error('Invalid view');
const file = name => path.join(dir, name);
const report = JSON.parse(await fs.readFile(file('run.json'), 'utf8'));
const scene = JSON.parse(await fs.readFile(file('scene.json'), 'utf8'));
const glb = await fs.readFile(file('scene.glb'));
if (glb.toString('ascii', 0, 4) !== 'glTF' || !report.stats.meshes) throw Error('No scene');
const bundle = await build({
  configFile: false, publicDir: false, logLevel: 'error',
  build: { write: false, lib: { name: 'Retrovisor', entry: 'scripts/flash-player.js', formats: ['iife'] } },
});
const js = [bundle].flat()[0].output.find(o => o.type === 'chunk').code;
const license = await fs.readFile('node_modules/three/LICENSE', 'utf8');
const detail = process.env.RETROVISOR_DETAIL?.split(',').map(Number);
if (detail && (detail.length !== 6 || !detail.every(Number.isFinite))) throw Error('Expected camera XYZ and target XYZ');
const payload = { glb: glb.toString('base64'), stats: report.stats, view, detail };
const html = `<!doctype html>
<html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Retrovisor · DeepSeek Flash</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#101320;color:#f5f5f4;display:grid;
grid-template-rows:auto minmax(0,1fr) auto;height:100dvh;font:15px system-ui,sans-serif}
header,footer,nav{display:flex;flex-wrap:wrap;align-items:center;gap:10px}
header,footer{justify-content:space-between;padding:15px clamp(15px,3vw,60px)}
header{border-bottom:1px solid #373949}footer{border-top:1px solid #373949}
canvas{width:100%;height:100%;background:radial-gradient(ellipse at center,#37405b 0%,#15192b 82%);touch-action:none}
b{font-size:18px;letter-spacing:2px;color:#92ebc8}
output,span{font:13px ui-monospace,monospace;color:#c3c9de}
a,button{color:#fff;background:#262c42;border:1px solid #464b68;border-radius:6px;padding:9px 14px;
font:600 14px system-ui;cursor:pointer;text-decoration:none}
a,button:hover,button[aria-pressed=true]{background:#92ebc8;color:#142237;border-color:#92ebc8}
@media(max-width:680px){nav{gap:5px}button,a{padding:8px 10px;font-size:13px}header,footer{padding:10px}footer span{display:none}}
</style>
<header><nav><b>RETROVISOR</b> DeepSeek V4.1 Flash</nav><output>Cargando…</output>
<a id="download" download="Retrovisor-Flash.glb">Guardar GLB ↓</a></header>
<canvas aria-label="Escena 3D creada por DeepSeek Flash mediante MCP"></canvas>
<footer><nav><button data-view="autor" hidden>Cámara de Flash</button><button data-view="inicio">Conjunto</button><button data-view="frente">Frente</button>
<button data-view="planta">Planta</button><button data-view="detalle">Detalle</button>
<button id="points" hidden aria-pressed="true">Apagar luces locales</button><button id="turn" aria-pressed="false">Girar</button></nav><span>Arrastra para orbitar · Rueda para acercar · Botón derecho para desplazar</span></footer>
<!-- Three.js
${license} -->
<script type="application/json" id="payload">${JSON.stringify(payload).replaceAll('<','\\u003c')}</script>
<script>${js.replaceAll('</script','<\\/script')}</script></html>`;
await fs.writeFile(file('visor.html'), html);
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH || undefined, timeout: 180000,
  args: ['--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'],
});
try {
  const page = await browser.newPage({ viewport: { width: 1400, height: 940 } });
  page.setDefaultTimeout(120000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') console.error(m.text().slice(0, 240)); });
  await page.context().setOffline(true);
  await page.goto(pathToFileURL(file('visor.html')).href);
  await page.waitForSelector('body[data-ready]');
  for (const name of [...(scene.camera ? ['autor'] : []), 'inicio', 'detalle', 'planta', 'frente']) {
    await page.locator('[data-view=' + name + ']').click();
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
    await page.locator('canvas').screenshot({ path: file(name + '.png') });
  }
  if (scene.lighting?.points?.length) {
    await page.locator('#points').click();
    await page.waitForSelector('#points[aria-pressed=false]');
    await page.locator('#points').click();
  }
  await page.locator('#turn').click();
  await page.waitForSelector('#turn[aria-pressed=true]');
  if (errors.length) throw Error(errors.join('\n'));
} finally { await browser.close(); }
const zip = new JSZip();
if (scene.camera) zip.file('autor.png', await fs.readFile(file('autor.png')));
for (const name of ['run.json','scene.glb','scene.json','visor.html','inicio.png','detalle.png','planta.png','frente.png','viewport.png'])
  zip.file(name, await fs.readFile(file(name)));
zip.file('LEEME.txt', [
  'Retrovisor · ' + report.model, '', report.prompt, '',
  'Abre visor.html sin conexión para girar, acercar y descargar la escena.',
  'scene.json es la escena editable de Retrovisor. scene.glb contiene la geometría exportada.',
  'viewport.png es la captura del editor.',
  scene.camera ? 'Cámara de Flash recupera el punto de vista creado por el modelo.' : 'El visor encuadra el conjunto automáticamente.',
  scene.lighting ? 'El visor recupera las luces, el cielo y la niebla de la escena.' : 'El visor utiliza luces de inspección.',
  'run.json incluye el encargo, las llamadas al editor y el resultado de la ejecución.',
].join('\n'));
await fs.writeFile(file('Retrovisor-Flash.zip'), await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }));
console.log('Verified offline viewer and packed', dir);
