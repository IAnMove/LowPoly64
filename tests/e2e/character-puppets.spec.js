import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { limitSoftwareRendering } from './helpers/scene-rendering.js';

// One second and a half: two syllables with a silence between them.
function recording() {
  const rate = 16000, samples = rate * 1.5, file = Buffer.alloc(44 + samples * 2);
  file.write('RIFF', 0); file.writeUInt32LE(36 + samples * 2, 4); file.write('WAVEfmt ', 8);
  file.writeUInt32LE(16, 16); file.writeUInt16LE(1, 20); file.writeUInt16LE(1, 22); file.writeUInt32LE(rate, 24); file.writeUInt32LE(rate * 2, 28); file.writeUInt16LE(2, 32); file.writeUInt16LE(16, 34);
  file.write('data', 36); file.writeUInt32LE(samples * 2, 40);
  for (let i = 0; i < samples; i++) { const t = i / rate; if ((t > 0.2 && t < 0.5) || (t > 0.9 && t < 1.2)) file.writeInt16LE(Math.round(16000 * Math.sin(2 * Math.PI * 400 * t)), 44 + i * 2); }
  return { name: 'Buenas noches.wav', mimeType: 'audio/wav', buffer: file };
}

async function open(page, url = '/?studio=characters') {
  await limitSoftwareRendering(page);
  const errors = [], origin = new URL(test.info().project.use.baseURL).origin;
  page.on('pageerror', e => errors.push(e.message));
  await page.route(target => target.origin !== origin, route => route.abort());
  await page.addInitScript(() => localStorage.setItem('lowpoly64-lang', 'es'));
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  return { dialog: page.locator('#character-pieces'), errors };
}
const shown = (dialog, name) => expect(dialog).toHaveAttribute('data-shown', name, { timeout: 60000 });
const settled = dialog => expect(dialog.locator('[data-status]')).toHaveText('', { timeout: 60000 });

// How far apart the two jaws turn during a clip of a GLB.
const jaws = file => {
  const length = file.readUInt32LE(12), json = JSON.parse(file.subarray(20, 20 + length)), body = file.subarray(28 + length);
  return name => {
    const clip = json.animations.find(a => a.name === name), node = json.nodes.findIndex(n => /^Jaw/.test(n.name));
    const channel = clip.channels.find(c => c.target.node === node && c.target.path === 'rotation'), data = json.accessors[clip.samplers[channel.sampler].output], view = json.bufferViews[data.bufferView];
    const turns = Array.from({ length: data.count }, (_, i) => body.readInt16LE((view.byteOffset ?? 0) + (data.byteOffset ?? 0) + i * (view.byteStride ?? 8)) / 32767);
    return Math.max(...turns) - Math.min(...turns);
  };
};

test('a puppet is crossed, takes a voice, leaves as a GLB and stays in the scene', async ({ page }) => {
  test.setTimeout(240000);
  const { dialog, errors } = await open(page);
  await shown(dialog, /./);
  await settled(dialog);
  await dialog.locator('[data-style=marioneta-cripta]').click();
  await shown(dialog, 'Obdón');
  await settled(dialog);
  await expect(dialog.locator('[data-counts]')).toBeHidden();
  await expect(dialog.locator('[data-ready] option')).toHaveCount(7);
  await dialog.locator('[data-cross]').click();
  await expect(dialog.locator('[data-name]')).toContainText('Mitad', { timeout: 60000 });
  await settled(dialog);
  await expect(dialog.locator('[data-ready]')).toHaveValue('');
  await dialog.locator('[data-ready]').selectOption({ label: 'Cirilo · ' + await page.evaluate(async () => (await import('/src/modules/characters/gothic/fichas-cripta.js')).FICHAS.cirilo.que) });
  await shown(dialog, 'Cirilo');
  await settled(dialog);

  await dialog.locator('[data-voice] summary').click();
  await expect(dialog.locator('[data-voice] p').first()).toContainText('Retrovisor no crea voces');
  await dialog.locator('[data-audio]').setInputFiles([recording(), { name: 'roto.mp3', mimeType: 'audio/mpeg', buffer: Buffer.from('nada') }]);
  await expect(dialog.locator('[data-voices] li')).toHaveCount(1);
  await expect(dialog.locator('[data-export-note]')).toContainText('roto.mp3');
  await dialog.locator('[data-quality]').selectOption('juego');
  const waiting = page.waitForEvent('download', { timeout: 120000 });
  await dialog.locator('[data-export]').click();
  const download = await waiting, turn = jaws(await readFile(await download.path()));
  expect(download.suggestedFilename()).toBe('cirilo.glb');
  expect(turn('Buenas noches')).toBeGreaterThan(0.1);
  await expect(dialog.locator('[data-export-note]')).toContainText('16 animaciones');

  await dialog.locator('[data-insert]').click();
  await expect(dialog).toHaveCount(0, { timeout: 120000 });
  const saved = await page.evaluate(async () => {
    const scene = await import('/src/modules/viewport/persistence.js'), { userObjects } = window.__LOWPOLY64_STATE__;
    await scene.openSceneText(scene.sceneText());
    const { character, animationClips } = userObjects.children[0].userData;
    return { style: character.style, voices: character.voices.map(v => [v.name, v.mouth.length]), clips: animationClips.map(c => c.name) };
  });
  expect(saved).toMatchObject({ style: 'marioneta-cripta', voices: [['Buenas noches', 45]] });
  expect(saved.clips).toContain('Buenas noches');
  await page.evaluate(() => window.openCharacterPieces({ target: window.__LOWPOLY64_STATE__.userObjects.children[0], voice: true }));
  await shown(dialog, 'Cirilo');
  await expect(dialog.locator('[data-insert]')).toHaveText('Cambiar en la escena');
  await expect(dialog.locator('[data-voices] li')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('a foam puppet goes from its theatre to the scene', async ({ page }) => {
  test.setTimeout(240000);
  const { dialog, errors } = await open(page, '/?studio=puppets&puppet=chispas'), theatre = page.locator('#puppet-studio');
  await expect(theatre).toHaveAttribute('data-shown', 'chispas', { timeout: 60000 });
  await theatre.locator('[data-voice]').click();
  await shown(dialog, 'Chispas');
  await settled(dialog);
  await expect(dialog.locator('[data-export]')).toBeVisible();
  await expect(dialog.locator('[data-cross]')).toBeHidden();
  await dialog.locator('[data-insert]').click();
  await expect(dialog).toHaveCount(0, { timeout: 120000 });
  const made = await page.evaluate(() => { const group = window.__LOWPOLY64_STATE__.userObjects.children[0]; const tints = []; group.traverse(node => { if (node.isMesh && node.material.emissive) tints.push(node.material.emissiveIntensity); }); return { plan: group.userData.character.plan, clips: group.userData.animationClips.length, tint: Math.max(...tints) }; });
  expect(made).toEqual({ plan: { cast: 'chispas', nombre: 'Chispas' }, clips: 15, tint: 0.06 });
  expect(errors).toEqual([]);
});

test('a full-body character keeps its parts after a visit to the puppets', async ({ page }) => {
  test.setTimeout(180000);
  const { dialog, errors } = await open(page);
  await shown(dialog, /./);
  await settled(dialog);
  const name = await dialog.getAttribute('data-shown'), legs = dialog.locator('[data-count=legs] output'), before = await legs.textContent();
  await dialog.locator('[data-style=marioneta-cute]').click();
  await shown(dialog, 'Lola');
  await settled(dialog);
  await dialog.locator('[data-action=bailar]').click();
  await dialog.locator('[data-style=cripta]').click();
  await shown(dialog, name);
  await settled(dialog);
  await expect(legs).toBeVisible();
  await expect(legs).toHaveText(before);
  expect(errors).toEqual([]);
});
