import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import JSZip from 'jszip';
import { exportGLB } from '../../object-api.js';
import { openDirect } from './helpers/retro-direct.js';

test('one offline download contains a portable Godot scene and three exact GLBs', async ({page}) => {
  const panel = page.locator('.ai-object-plan');
  const check = await openDirect(page, '&asset=lucerna', undefined, '.ai-object-plan');
  const picker = panel.locator('[data-game-lod]');
  const button = panel.locator('[data-object-game]');
  const original = await panel.locator('textarea').inputValue();
  const download = async target => {
    const next = page.waitForEvent('download', {timeout: 90000});
    await target.click();
    const file = await next;
    return { name:file.suggestedFilename(), data:await readFile(await file.path()) };
  };

  const design = JSON.parse((await download(panel.locator('[data-json]'))).data);
  await picker.selectOption('godot');
  await expect(button).toHaveText('ZIP para Godot');
  const { name, data } = await download(button);
  expect(name).toMatch(/^rv_[a-z0-9_]+_[0-9a-f]{8}\.zip$/);
  const zip = await JSZip.loadAsync(data, { checkCRC32:true });
  const id = name.slice(0, -4);
  const get = (path, type='text') => zip.file(id+'/'+path).async(type);
  expect(Object.keys(zip.files)).toHaveLength(7);
  expect(JSON.parse(await get('retrovisor.json'))).toEqual(design);
  const controller = await readFile(new URL('../../scripts/game-demo/godot/game_asset.gd', import.meta.url), 'utf8');
  expect((await get('game_asset.gd')).replaceAll('\r\n','\n')).toBe(controller.replaceAll('\r\n','\n'));
  const scene = await get(id+'.tscn');
  expect(scene).toContain('path="game_asset.gd"');
  for (const lod of [0,1,2]) {
    const path = id + '_LOD' + lod + '.glb';
    expect(scene).toContain('path="'+path+'"');
    const actual = await get(path,'nodebuffer');
    expect(actual.equals(exportGLB(design,{game:true,lod}).glb)).toBe(true);
  }
  await expect(panel.locator('[role=status]')).toContainText('Godot 4');
  await expect(panel.locator('textarea')).toHaveValue(original);
  await picker.selectOption('0');
  await expect(button).toHaveText('GLB para juego');

  // A host can prohibit module workers. The fallback in the workshop must
  // produce the same files without touching a provider.
  await panel.locator('[data-edit]').click();
  await page.evaluate(()=>{ window.Worker = undefined; });
  await page.locator('#object-studio [data-game-lod]').selectOption('godot');
  const again = await download(page.locator('#object-studio [data-game-glb]'));
  expect(again.data.equals(data)).toBe(true);
  check();
});
