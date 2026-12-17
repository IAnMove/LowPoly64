// Load the exact HTML shipped in the ZIP via file://, with the network disabled.
import { chromium } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import JSZip from 'jszip';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const output = join(root, 'artifacts/portrait-demo');
const zip = await JSZip.loadAsync(await readFile(join(output, 'retrovisor-reina.zip')), { checkCRC32: true });
assert.deepEqual(Object.keys(zip.files).sort(), ['Licencias.txt', 'Retrovisor.html']);
const file = join(output, 'Retrovisor.html');
await writeFile(file, await zip.file('Retrovisor.html').async('nodebuffer'));
const receipt = JSON.parse(await readFile(join(root, 'src/data/psx/flash-portraits.json'), 'utf8')).queen;
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH || undefined });
try {
  for (const [width, height] of [[1366, 850], [390, 844]]) {
    const page = await browser.newPage({ viewport: { width, height }, offline: true });
    const faults = [];
    // Exercise copy and selection fallback without touching the actual system clipboard.
    await page.addInitScript(deny => {
      Object.defineProperty(navigator, 'clipboard', { value: { writeText: async text => {
        if (deny) throw Error('Clipboard unavailable');
        window.copiedText = text;
      } } });
    }, width < 500);
    page.on('pageerror', error => faults.push(error.message));
    page.on('console', message => {
      if (message.type() === 'error') faults.push(message.text().slice(0, 250));
    });
    page.on('request', request => {
      if (/^https?:/i.test(request.url())) faults.push(new URL(request.url()).origin);
    });
    const shot = async name => {
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      return page.screenshot({ path: join(output, name + '-' + width + '.jpg'), quality: 92, fullPage: true });
    };
    await page.goto(pathToFileURL(file).href);
    await page.evaluate(() => document.fonts.ready);
    await page.locator('#loading').waitFor({ state: 'hidden', timeout: 30000 });
    assert.ok(await page.locator('#still').isHidden());
    const initial = await shot('portrait');
    // Sample the face on either side, leaving clearance for the divider's shadow.
    const region = async start => {
      const {x, y, width: w, height: h} = await page.locator('#view').boundingBox();
      return page.screenshot({clip:{
        x: Math.floor(x + w * start), y: Math.floor(y + h * 0.35),
        width: Math.floor(w * 0.1), height: Math.floor(h * 0.18),
      }});
    };
    assert.deepEqual(faults, []);
    assert.ok(await page.locator('#loading').isHidden());
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.ok(await page.evaluate(() => document.querySelector('#download').getBoundingClientRect().bottom <= innerHeight));
    const ps2Right = await region(0.55);
    for (const [look, face] of [['ps2', 256], ['psx', 96]]) {
      await page.locator('[data-look=' + look + ']').click();
      assert.equal(await page.locator('#face').textContent(), face + ' × ' + face + ' px');
      const downloading = page.waitForEvent('download');
      await page.locator('#download').click();
      const download = await downloading;
      assert.equal(download.suggestedFilename(), 'Retrovisor-Reina-' + look.toUpperCase() + '.glb');
      const original = await readFile(join(output, look + '.glb'));
      assert.ok(original.equals(await readFile(await download.path())));
      console.log(width, look, await page.locator('#triangles').textContent(), 'triangles,', face, 'px, GLB bytes match');
    }
    const psx = await shot('psx');
    assert.ok(!psx.equals(initial));
    const psxLeft = await region(0.35);
    assert.ok(!ps2Right.equals(await region(0.55)));
    await page.locator('#compare').click();
    await shot('compare');
    assert.equal(await page.locator('#triangles').textContent(), '96 × 96 px');
    assert.equal(await page.locator('#face').textContent(), '256 × 256 px');
    assert.ok(psxLeft.equals(await region(0.35)), 'The left side must be the same PSX camera');
    assert.ok(ps2Right.equals(await region(0.55)), 'The right side must be the same PS2 camera');
    const range = page.locator('#divider');
    const box = await range.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.8, box.y + box.height / 2, { steps: 4 });
    await page.mouse.up();
    assert.ok(Number(await range.inputValue()) > 75);
    await range.press('Home');
    await shot('divider');
    assert.ok(ps2Right.equals(await region(0.55)));
    assert.ok(!psxLeft.equals(await region(0.35)));
    await page.locator('#compare').click();
    await page.locator('#figure').click();
    const figure = await shot('figure');
    const beforeWire = await region(0.55);
    await page.locator('#wire').click();
    const wire = await shot('wire');
    assert.ok(!wire.equals(figure));
    assert.ok(!beforeWire.equals(await region(0.55)));
    await page.locator('canvas').focus();
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('+');
    assert.ok(!wire.equals(await shot('rotated')));
    await page.locator('#wire').click();
    await page.locator('#portrait').click();
    await page.locator('[data-look=ps2]').click();
    const canvas = await page.locator('canvas').boundingBox();
    const x = canvas.x + canvas.width / 2;
    const y = canvas.y + canvas.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 78, y + 9, { steps: 4 });
    await page.mouse.up();
    assert.ok(!initial.equals(await shot('dragged')));
    await page.locator('#show-plan').click();
    await shot('plan');
    assert.equal(await page.locator('#brief').textContent(), '«' + receipt.brief + '»');
    await page.locator('#copy').click();
    assert.equal(await page.evaluate(() => window.copiedText ?? window.getSelection().toString()), receipt.raw);
    const saving = page.waitForEvent('download');
    await page.locator('#raw').click();
    const plan = await saving;
    assert.equal(await readFile(await plan.path(), 'utf8'), receipt.raw);
    await page.keyboard.press('Escape');
    assert.ok(await page.locator('#plan').isHidden());
    assert.deepEqual(faults, []);
    await page.close();
  }
  for (const javaScriptEnabled of [true, false]) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, javaScriptEnabled, offline: true });
    if (javaScriptEnabled) {
      await page.addInitScript(() => {
        const getContext = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function(type, ...rest) {
          return type.includes('webgl') ? null : getContext.call(this, type, ...rest);
        };
      });
    }
    await page.goto(pathToFileURL(file).href);
    const picture = page.locator('#still img');
    await picture.waitFor({ state: 'visible', timeout: 10000 });
    assert.ok(await picture.evaluate(image => image.naturalWidth > 0));
    assert.ok(await page.locator('.tools').isHidden());
    if (javaScriptEnabled) {
      await page.locator('[data-look=psx]').click();
      const offered = page.waitForEvent('download');
      await page.locator('#download').click();
      const original = await readFile(join(output, 'psx.glb'));
      assert.ok(original.equals(await readFile(await (await offered).path())));
    } else {
      assert.ok(await page.locator('.controls').isHidden());
    }
    const test = javaScriptEnabled ? 'no-webgl' : 'no-script';
    await page.screenshot({path: join(output, test + '.jpg'), quality: 92, fullPage: true});
    console.log('Verified static view:', test);
    await page.close();
  }
} finally {
  await browser.close();
}
