// Make a self-contained sample from two real editor downloads. No API credentials,
// file picker, model gateway or externally hosted viewer is involved.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { build, preview } from 'vite';
import JSZip from 'jszip';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const output = join(root, 'artifacts/portrait-demo');
const looks = ['psx', 'ps2'];
const executablePath = process.env.PLAYWRIGHT_EXECUTABLE_PATH || undefined;
const source = JSON.parse(await readFile(join(root, 'src/data/psx/flash-portraits.json'), 'utf8')).queen;
const { model, brief, raw, outputTokens } = source;
assert.equal(JSON.parse(raw).name, 'Reina exiliada');
await mkdir(output, { recursive: true });

function fingerprint(bytes) {
  assert.equal(bytes.readUInt32LE(0), 0x46546c67);
  assert.equal(bytes.readUInt32LE(4), 2);
  assert.equal(bytes.readUInt32LE(8), bytes.length);
  const size = bytes.readUInt32LE(12);
  const metadata = bytes.subarray(20, 20 + size).toString();
  const data = JSON.parse(metadata);
  assert.ok(data.meshes.length && data.images.length);
  assert.ok([...data.buffers, ...data.images].every(part => !part.uri), 'GLB must contain its resources');
  assert.doesNotMatch(metadata, /https?:|file:|[a-z]:[\\/]|Bearer |sk-[\w-]{18,}/i);

  // The exporter creates new object IDs. Async PNG encoding can also reorder
  // the binary chunks. Compare actual content in glTF reference order.
  const hash = createHash('sha256');
  function addView(item) {
    const { byteOffset = 0, byteLength } = data.bufferViews[item.bufferView];
    const start = 28 + size + byteOffset;
    hash.update(bytes.subarray(start, start + byteLength));
  }
  data.accessors.forEach(addView);
  data.images.forEach(addView);
  const nodes = data.nodes.map(({ extras, ...transform }) => transform);
  const { meshes, materials, textures, samplers } = data;
  hash.update(JSON.stringify({ nodes, meshes, materials, textures, samplers }));
  return hash.digest('hex');
}

async function download(page, look) {
  await page.locator('.ai-progress[data-state=done]').waitFor({ state: 'attached' });
  await page.locator('[data-look=' + look + '][aria-pressed=true]').waitFor({ state: 'attached' });
  const downloading = page.waitForEvent('download');
  await page.locator('#btn-export').click();
  const model = await downloading;
  return readFile(await model.path());
}

async function exportModels() {
  const app = await preview({
    configFile: false, root, preview: { host: '127.0.0.1', open: false, port: 41760 },
  });
  let browser;
  try {
    browser = await chromium.launch({ executablePath });
    const origin = 'http://127.0.0.1:' + app.httpServer.address().port;
    const url = origin + '/es/?studio=ai&provider=deepseek';
    const page = await browser.newPage({ viewport: { width: 1400, height: 980 } });
    page.setDefaultTimeout(90000);
    const problems = [];
    page.on('pageerror', error => problems.push(error.message));
    await page.route('**/*', route => {
      const req = route.request();
      if (new URL(req.url()).origin === origin && req.method() === 'GET') return route.continue();
      problems.push('Blocked request to ' + new URL(req.url()).origin);
      return route.abort();
    });
    const hashes = {};
    for (const look of looks) {
      await page.goto(url + '&trial=queen&shot=portrait&finish=' + look);
      const bytes = await download(page, look);
      hashes[look] = fingerprint(bytes);
      await writeFile(join(output, look + '.glb'), bytes);
      console.log(look, bytes.length, 'bytes');
    }
    assert.notEqual(hashes.psx, hashes.ps2);
    // Verify that the exact JSON offered by the viewer still opens in the
    // normal paste workflow and generates the pictured PS2 model.
    await page.goto(url);
    await page.locator('[data-profile=actor]').click();
    await page.locator('.ai-paste > summary').click();
    await page.locator('#ai-paste-json').fill(raw);
    await page.locator('[data-apply-json]').click();
    assert.equal(fingerprint(await download(page, 'ps2')), hashes.ps2);
    assert.deepEqual(problems, []);
    console.log('The original Flash reply reproduces the PS2 model offline.');
  } finally {
    await browser?.close();
    await app.close();
  }
}

async function packageViewer() {
  const result = await build({
    root, configFile: false, publicDir: false, logLevel: 'warn',
    build: {
      target: 'es2022', write: false, minify: true,
      lib: { entry: join(here, 'viewer.js'), formats: ['iife'], name: 'Retrovisor' },
    },
  });
  const [{ code }] = (Array.isArray(result) ? result[0] : result).output;
  assert.ok(code && !/<\/script/i.test(code));
  const receipt = JSON.stringify({ model, brief, raw, outputTokens }).replaceAll('<', '\\u003c');
  const models = {};
  for (const look of looks) {
    const bytes = await readFile(join(output, look + '.glb'));
    fingerprint(bytes);
    models[look] = bytes.toString('base64');
  }
  const font = await readFile(join(root, 'src/assets/fonts/press-start-2p.woff2'));
  const fontLicense = await readFile(join(root, 'public/press-start-2p-OFL.txt'), 'utf8');
  const license = await readFile(join(root, 'node_modules/three/LICENSE'), 'utf8');
  const still = await readFile(join(root, 'docs/retrovisor-demo/psx-ps2.jpg'));
  const css = await readFile(join(here, 'viewer.css'), 'utf8');
  const hash = createHash('sha256').update(code.replace(/\r\n?/g, '\n')).digest('base64');
  const html = (await readFile(join(here, 'index.html'), 'utf8'))
    .replace('__HASH__', hash)
    .replace('/* LAYOUT */', () => css)
    .replace('/* FONT */', () => font.toString('base64'))
    .replace('/* STILL */', () => still.toString('base64'))
    .replace('/* RECEIPT */', () => receipt)
    .replace('/* MODELS */', () => JSON.stringify(models))
    .replace('/* BUNDLE */', () => code)
    .replace('<!-- NOTICES -->', () => '<!--\n' + license + '\n' + fontLicense + '\n-->');
  const zip = new JSZip();
  zip.file('Retrovisor.html', html);
  zip.file('Licencias.txt', license + '\n' + fontLicense);
  const data = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 8 } });
  const check = await JSZip.loadAsync(data, { checkCRC32: true });
  assert.equal(await check.file('Retrovisor.html').async('string'), html);
  await writeFile(join(output, 'Retrovisor.html'), html);
  await writeFile(join(output, 'retrovisor-reina.zip'), data);
  console.log('Offline sample in ' + output + ' (' + data.length + ' bytes)');
}

if (!process.argv.includes('--reuse-models')) await exportModels();
await packageViewer();
