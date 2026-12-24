import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

const READY = { timeout: 60000 };
const open = async (page, url = '/', lang = 'es') => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && /shader|THREE|WebGL/i.test(m.text())) errors.push(m.text()); });
  await page.addInitScript(value => localStorage.setItem('lowpoly64-lang', value), lang);
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__LOWPOLY64_READY__);
  return errors;
};
// How many different colours the canvas shows: an empty view has one.
const colours = page => page.locator('#style-studio canvas').evaluate(async canvas => {
  await new Promise(requestAnimationFrame);
  const copy = document.createElement('canvas'), g = copy.getContext('2d');
  copy.width = copy.height = 48;
  g.drawImage(canvas, 0, 0, 48, 48);
  const { data } = g.getImageData(0, 0, 48, 48), seen = new Set();
  for (let i = 0; i < data.length; i += 4) seen.add([data[i] >> 4, data[i + 1] >> 4, data[i + 2] >> 4].join());
  return seen.size;
});

// Small enough for a computer that draws without a graphics card.
test.use({ viewport: { width: 760, height: 520 } });

for (const group of [['clay', 'felt', 'tin', 'paper'], ['crochet', 'porcelain', 'wood', 'shadow'], ['engraving', 'psx', 'plain']]) {
  test(`a figure is drawn as ${group.join(', ')}`, async ({ page }) => {
    test.setTimeout(150000);
    const errors = await open(page, `/?studio=styles&style=${group[0]}&figure=cat`);
    const studio = page.locator('#style-studio');
    await expect(studio.locator('[data-look]')).toHaveCount(11);
    for (const id of group) {
      await studio.locator(`[data-look=${id}]`).click();
      await expect(studio).toHaveAttribute('data-shown', id, READY);
      expect(await colours(page), id).toBeGreaterThan(8);
    }
    expect(errors).toEqual([]);
  });
}

test('layers and clips change and a picture is saved', async ({ page }, info) => {
  test.setTimeout(150000);
  const errors = await open(page, '/?studio=styles&style=clay&figure=cat');
  const studio = page.locator('#style-studio');
  await expect(studio).toHaveAttribute('data-shown', 'clay', READY);
  await studio.locator('[data-layer=filter]').uncheck();
  await studio.locator('[data-move=walk]').click();
  await expect(studio.locator('[data-move=walk]')).toHaveAttribute('aria-pressed', 'true', READY);
  const pending = page.waitForEvent('download');
  await studio.locator('[data-image]').click();
  const saved = await pending, path = info.outputPath('style.png');
  expect(saved.suggestedFilename()).toMatch(/-plastilina\.png$/);
  await saved.saveAs(path);
  expect((await readFile(path)).length).toBeGreaterThan(50000);
  expect(errors).toEqual([]);
});

test('the scene and a file of the person take a style and stay as they were', async ({ page }, info) => {
  test.setTimeout(180000);
  const errors = await open(page, '/', 'en');
  await page.evaluate(async () => {
    const [{ findTemplate, instantiateTemplateDefinition }, { state }] = await Promise.all([import('/src/modules/viewport/templates.js'), import('/src/modules/shared/state.js')]);
    const [a, b] = ['house', 'house'].map(id => instantiateTemplateDefinition(findTemplate(id)));
    b.position.x = 4;
    state.userObjects.add(a, b);
  });
  const facts = () => page.evaluate(() => {
    const list = [];
    window.__LOWPOLY64_STATE__.userObjects.traverse(o => o.isMesh && list.push([o.parent?.uuid, o.geometry.uuid, o.material.uuid, o.geometry.attributes.position.count]));
    return JSON.stringify(list);
  });
  const before = await facts();
  await page.evaluate(() => window.openStyleStudio({ look: 'tin' }));
  const studio = page.locator('#style-studio');
  await expect(studio.locator('[data-source] option').first()).toHaveText('The whole scene (2)');
  await expect(studio).toHaveAttribute('data-shown', 'tin', READY);
  expect(await colours(page)).toBeGreaterThan(8);

  const file = await page.evaluate(async () => {
    const [{ GLTFExporter }, { BoxGeometry, Mesh, MeshStandardMaterial }] = await Promise.all([import('/node_modules/three/examples/jsm/exporters/GLTFExporter.js'), import('/node_modules/three/build/three.module.js')]);
    const bytes = await new GLTFExporter().parseAsync(new Mesh(new BoxGeometry(), new MeshStandardMaterial({ color: '#c03020' })), { binary: true });
    return [...new Uint8Array(bytes)];
  });
  await studio.locator('[data-model]').setInputFiles({ name: 'mine.glb', mimeType: 'model/gltf-binary', buffer: Buffer.from(file) });
  await expect(studio.locator('[data-source]')).toHaveValue('file');
  await studio.locator('[data-look=wood]').click();
  await expect(studio).toHaveAttribute('data-shown', 'wood', READY);
  await studio.locator('[data-model]').setInputFiles({ name: 'broken.glb', mimeType: 'model/gltf-binary', buffer: Buffer.from('nothing') });
  await expect(studio.locator('[data-status]')).not.toHaveText('', READY);
  await expect(studio.locator('[data-image]')).toBeDisabled();

  await studio.locator('[data-close]').click();
  await expect(studio).toHaveCount(0);
  expect(await facts()).toBe(before);
  expect(errors).toEqual([]);
});

test('the video is recorded and the panel fits a phone', async ({ page }) => {
  test.setTimeout(180000);
  await page.setViewportSize({ width: 390, height: 844 });
  const errors = await open(page, '/?studio=styles&style=engraving&figure=cat');
  const studio = page.locator('#style-studio');
  await expect(studio).toHaveAttribute('data-shown', 'engraving', READY);
  expect(await studio.evaluate(d => d.scrollWidth - d.clientWidth)).toBeLessThanOrEqual(0);
  const button = studio.locator('[data-video]'), pending = page.waitForEvent('download', { timeout: 60000 });
  await button.click();
  await expect(button).toContainText('Parar');
  await page.waitForTimeout(1500);
  await button.click();
  expect((await pending).suggestedFilename()).toMatch(/\.(mp4|webm)$/);
  await expect(button).toContainText('Grabar');
  expect(errors).toEqual([]);
});

test('a piece that is a mesh by itself keeps its place in a style', async ({ page }) => {
  test.setTimeout(150000);
  const errors = await open(page);
  await page.evaluate(async () => {
    const [{ BoxGeometry, Mesh, MeshStandardMaterial }, { state }] = await Promise.all([import('/node_modules/three/build/three.module.js'), import('/src/modules/shared/state.js')]);
    state.userObjects.add(new Mesh(new BoxGeometry(), new MeshStandardMaterial({ color: '#ff00ff' })));
    await window.openStyleStudio({ look: 'plain' });
  });
  const studio = page.locator('#style-studio');
  // Without its set, the only magenta in the view is the piece.
  await studio.locator('[data-layer=light]').evaluate(box => { if (box.checked && !box.disabled) box.click(); });
  for (const id of ['plain', 'clay', 'tin']) {
    await studio.locator(`[data-look=${id}]`).click();
    await expect(studio).toHaveAttribute('data-shown', id, READY);
    const middle = await studio.locator('canvas').evaluate(async canvas => {
      await new Promise(requestAnimationFrame);
      const copy = document.createElement('canvas'), g = copy.getContext('2d');
      copy.width = copy.height = 32;
      g.drawImage(canvas, 0, 0, 32, 32);
      const { data } = g.getImageData(0, 0, 32, 32);
      let count = 0;
      for (let i = 0; i < data.length; i += 4) if (data[i] > data[i + 1] + 50 && data[i + 2] > data[i + 1] + 50) count++;
      return count;
    });
    expect(middle, id).toBeGreaterThan(40);
  }
  expect(errors).toEqual([]);
});

test('a model that is too heavy takes a style through a lighter copy', async ({ page }) => {
  test.setTimeout(180000);
  const errors = await open(page, '/', 'en');
  await page.evaluate(async () => {
    const [{ state }, { Mesh, MeshStandardMaterial, TorusKnotGeometry }] = await Promise.all([import('/src/modules/shared/state.js'), import('/node_modules/three/build/three.module.js')]);
    const heavy = new Mesh(new TorusKnotGeometry(1, .35, 400, 130), new MeshStandardMaterial({ color: '#c04020' }));
    heavy.name = 'Heavy';
    state.userObjects.add(heavy);
  });
  await page.evaluate(() => window.openStyleStudio({ look: 'clay' }));
  const studio = page.locator('#style-studio'), note = studio.locator('[data-light]');
  await expect(studio).toHaveAttribute('data-shown', 'clay', { timeout: 120000 });
  await expect(note).toHaveText(/^Lighter copy for this style: from 104,000 to [78]\d,\d{3} triangles\. Your model does not change\.$/);
  expect(await colours(page)).toBeGreaterThan(8);
  await studio.locator('[data-look=engraving]').click();
  await expect(studio).toHaveAttribute('data-shown', 'engraving', READY);
  await expect(note).toBeHidden();
  expect(await page.evaluate(() => window.__LOWPOLY64_STATE__.userObjects.children[0].geometry.index.count / 3)).toBe(104000);
  expect(errors).toEqual([]);
});
