import { chromium } from '@playwright/test';
import { createServer } from 'vite';
import fs from 'node:fs/promises';
import { build } from 'vite';
import { gzipSync } from 'node:zlib';
import { pathToFileURL } from 'node:url';
import JSZip from 'jszip';
import { consoleTemplates, consoleGuide, consoleRecipe } from '../src/modules/consoles/templates.js';
import assert from 'node:assert/strict';

const output = 'artifacts/consoles';
const thumbs = 'public/console-previews';
await fs.mkdir(output, { recursive: true });
const writeThumbs = process.argv.includes('--thumbnails');
if (writeThumbs) await fs.mkdir(thumbs, { recursive: true });
const server = await createServer({
  server: { host: '127.0.0.1', port: 41839, strictPort: true, hmr: false },
  logLevel: 'error',
});
let browser;
try {
  await server.listen();
  browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH,
    args: ['--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'],
  });
  const page = await browser.newPage({ viewport: { width: 1360, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
  const zip = new JSZip();
  const assets = {};
  const covers = {};
  await page.goto('http://127.0.0.1:41839/');
  await page.waitForFunction(() => window.__LOWPOLY64_READY__, null, { timeout: 60000 });
  await page.evaluate(async () => {
    (await import('/src/modules/shared/i18n.js')).setLang('es');
    const { buildConsole, buildFriend } = await import('/src/modules/consoles/build.js');
    const { glbArtifact } = await import('/src/modules/agent/glb-artifact.js');
    const { disposeCast } = await import('/src/modules/character-studio/cast/builder.js');
    window.exportCartridge = async (recipe) => {
      const { root, actor, stage, clips } = buildConsole(recipe);
      if (clips.length !== 16 || !actor.getObjectByName('Hips') || !stage.getObjectByName('FICHA_4'))
        throw Error('Incomplete scene');
      try {
        return (await glbArtifact(root, recipe.console)).data;
      } finally {
        disposeCast(root);
      }
    };
    window.exportFriend = async (id) => {
      const { actor } = buildFriend(id);
      const root = new actor.constructor();
      root.add(actor);
      try {
        return (await glbArtifact(root, 'friend')).data;
      } finally {
        disposeCast(root);
      }
    };
    await window.openConsoleTemplate();
  });
  const panel = page.locator('.rv-console');
  const waitReady = async () => {
    await page.waitForSelector('.rv-console:not([aria-busy])');
    assert.equal(await panel.locator('[data-status]').textContent(), '');
  };
  const contact = [];
  for (const info of Object.values(consoleTemplates)) {
    const { id, examples } = info;
    if (id !== 'n64') await panel.locator('[data-system=' + id + ']').click();
    for (const [i, variant] of Object.keys(info.variants).entries()) {
      const name = id + '-' + variant;
      if (i) await panel.locator('[data-variant]').selectOption(variant);
      await waitReady();
      await page.waitForTimeout(630);
      await panel.screenshot({ path: output + '/' + name + '-ui.png' });
      const images = await panel.locator('canvas').evaluate((c) => {
        const thumb = document.createElement('canvas');
        thumb.width = 320;
        thumb.height = 180;
        thumb.getContext('2d').drawImage(c, 0, 0, 320, 180);
        return { png: c.toDataURL(), webp: thumb.toDataURL('image/webp', 0.95) };
      });
      const png = Buffer.from(images.png.split(',')[1], 'base64');
      if (!i) covers[id] = Buffer.from(images.webp.split(',')[1], 'base64');
      contact.push({
        png: images.png,
        title: info.title[0],
        system: info.label,
        variant: info.variants[variant][0],
        color: info.colors[0],
      });
      await fs.writeFile(output + '/' + name + '.png', png);
      zip.file(id + '/' + name + '.png', png);
      for (const [j, example] of examples.entries()) {
        const recipe = consoleRecipe(id, example, variant);
        const base64 = await page.evaluate((recipe) => window.exportCartridge(recipe), recipe);
        const glb = Buffer.from(base64, 'base64');
        assert.equal(glb.subarray(0, 4).toString(), 'glTF');
        assets[JSON.stringify(recipe)] = gzipSync(glb).toString('base64');
        const label = name + '-' + (example.name || example.base).toLowerCase();
        zip.file(id + '/' + label + '.json', JSON.stringify(recipe, null, 2));
        if (!j) {
          await fs.writeFile(output + '/' + name + '.glb', glb);
          zip.file(id + '/' + name + '.glb', glb);
        }
      }
      console.log(name, 'rendered and exported');
    }
    const friend = await page.evaluate((id) => window.exportFriend(id), id);
    assets['friend-' + id] = gzipSync(Buffer.from(friend, 'base64')).toString('base64');
    zip.file(id + '/guia.txt', consoleGuide(id));
  }
  const sheet = await page.evaluate(async (entries) => {
    const canvas = document.createElement('canvas');
    canvas.width = 1648;
    canvas.height = 1036;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#101427';
    ctx.fillRect(0, 0, 1648, 1036);
    for (const [i, entry] of entries.entries()) {
      const x = 16 + 816 * (i % 2),
        y = 12 + 514 * Math.floor(i / 2);
      const image = new Image();
      image.src = entry.png;
      await image.decode();
      ctx.drawImage(image, x, y + 45, 800, 450);
      ctx.font = 'bold 20px "Press Start 2P",monospace';
      ctx.fillStyle = entry.color;
      ctx.fillText(entry.title, x, y + 30);
      ctx.font = '600 23px system-ui';
      ctx.textAlign = 'right';
      ctx.fillStyle = '#f5f2ee';
      ctx.fillText(entry.system + '   /   ' + entry.variant, x + 800, y + 31);
      ctx.textAlign = 'left';
    }
    return canvas.toDataURL().split(',')[1];
  }, contact);
  const image = Buffer.from(sheet, 'base64');
  await fs.writeFile(output + '/plantillas.png', image);
  zip.file('Plantillas.png', image);
  // Compare the checked-in recipes produced by local models using the exact
  // same live renderer as the editor. The render command needs no AI service.
  const results = JSON.parse(await fs.readFile('docs/examples/console-llms.json', 'utf8'));
  const samples = [];
  for (const { model, recipe, tokens, brief } of results) {
    const family = model.split(':')[0];
    const name = family + '-' + recipe.console + '-' + recipe.variant;
    zip.file('llm/' + name + '.json', JSON.stringify(recipe, null, 2));
    await panel.locator('[data-paste]').click();
    await panel.locator('[data-json]').fill(JSON.stringify(recipe));
    await panel.locator('[data-apply]').click();
    await waitReady();
    const png = await panel.locator('canvas').evaluate((c) => c.toDataURL());
    samples.push({ model, brief, png, tokens, title: recipe.cast.base });
  }
  zip.file('llm/encargos.json', JSON.stringify(results, null, 2));
  const matrix = await page.evaluate(async (samples) => {
    const c = document.createElement('canvas');
    c.width = 1328;
    c.height = 1672;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#101427';
    ctx.fillRect(0, 0, c.width, c.height);
    const names = [...new Set(samples.map((row) => row.model))];
    const captions = [...new Set(samples.map((row) => row.brief))];
    for (const row of samples) {
      const col = names.indexOf(row.model);
      const x = 16 + 656 * col,
        y = 15 + 412 * captions.indexOf(row.brief);
      const image = new Image();
      image.src = row.png;
      await image.decode();
      ctx.drawImage(image, x, y + 33, 640, 360);
      ctx.fillStyle = col ? '#79fff2' : '#ffe05a';
      ctx.font = 'bold 18px monospace';
      ctx.fillText((col ? 'Qwen3 4B' : 'DeepSeek R1 1.5B') + '  /  ' + row.title.toUpperCase(), x, y + 22);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#c9cfef';
      ctx.fillText(row.tokens + ' tokens', x + 640, y + 22);
      ctx.textAlign = 'left';
    }
    return c.toDataURL().split(',')[1];
  }, samples);
  const gallery = Buffer.from(matrix, 'base64');
  await fs.writeFile(output + '/modelos.png', gallery);
  zip.file('llm/Modelos.png', gallery);
  if (writeThumbs)
    for (const [key, data] of Object.entries(covers)) await fs.writeFile(thumbs + '/' + key + '.webp', data);
  if (!process.argv.includes('--renders-only')) {
    const bundle = await build({
      configFile: false,
      publicDir: false,
      logLevel: 'error',
      build: { write: false, lib: { name: 'Retrovisor', entry: 'scripts/console-player.js', formats: ['iife'] } },
    });
    const js = [bundle].flat()[0].output.find((o) => o.type === 'chunk').code;
    const css = await fs.readFile('src/modules/consoles/viewer.css', 'utf8');
    const license = await fs.readFile('node_modules/three/LICENSE', 'utf8');
    const html = `<!doctype html><html lang="es"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Retrovisor · Isla Bellota y Andén 07</title>
    <style>body{display:grid;min-height:100dvh;margin:0;background:#080b16}${css}</style>
    <main></main>
    <!-- Three.js
    ${license} -->
    <script id="assets" type="application/json">${JSON.stringify(assets).replaceAll('<', '\\u003c')}</script>
    <script>${js.replaceAll('</script', '<\\/script')}</script></html>`;
    const portable = 'artifacts/Retrovisor-Consolas.html';
    await fs.writeFile(portable, html);
    zip.file('Retrovisor-Consolas.html', html);
    zip.file(
      'LEEME.txt',
      `Retrovisor · Plantillas por consola

Abre Retrovisor-Consolas.html con un navegador moderno con WebGL 2 y descompresión gzip. No hace falta servidor ni conexión.
Elige consola, ambiente y personaje. Mueve al personaje con WASD, las flechas o tocando el suelo o un objeto.
Tienes cuatro GLB completos en las carpetas n64 y ps1. Puedes descargar las doce combinaciones desde el visor.
Para retocar las piezas, abre un .json en Retrovisor con Importar JSON. La escena y el personaje son dos grupos editables.
Puedes copiar guia.txt en un modelo de lenguaje y añadir tu encargo.
En llm se incluyen ocho recetas de DeepSeek y Qwen, los encargos originales y las imágenes de comparación.
Los fondos lejanos, el clima y la lógica de recogida son parte del visor. Los GLB incluyen el nivel y el personaje con 16 animaciones.
`,
    );
    await fs.writeFile(
      'artifacts/Retrovisor-Consolas.zip',
      await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }),
    );
    await page.goto(pathToFileURL(portable).href);
    await waitReady();
    for (const { id, variants, examples } of Object.values(consoleTemplates)) {
      await panel.locator('[data-system=' + id + ']').click();
      await waitReady();
      for (const variant of Object.keys(variants)) {
        await panel.locator('[data-variant]').selectOption(variant);
        await waitReady();
        for (const j of examples.keys()) {
          await panel.locator('[data-actor]').selectOption(String(j));
          await waitReady();
        }
      }
      await panel.screenshot({ path: output + '/' + id + '-portable.png' });
      console.log(id, 'all offline models opened');
    }
    for (const b of await panel.locator('[data-pickup]').all()) {
      if (await b.isHidden()) continue;
      await b.click();
      await b.waitFor({ state: 'hidden', timeout: 20000 });
    }
    assert.equal(await panel.locator('output').innerText(), '5 / 5');
    console.log('Offline playthrough complete.');
  }
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  await server.close();
}
