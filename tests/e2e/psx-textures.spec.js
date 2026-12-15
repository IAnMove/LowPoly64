import { test, expect } from '@playwright/test';
import { limitSoftwareRendering } from './helpers/scene-rendering.js';

test('editable Flash street, SVG signs, texture undo and embedded GLB maps', async ({page})=>{
  test.setTimeout(240000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await limitSoftwareRendering(page);
  await page.goto('/?demo=flash-compact',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__LOWPOLY64_STATE__?.userObjects.children.length===12,null,{timeout:90000});
  const read=()=>page.evaluate(()=>{
    const root=window.__LOWPOLY64_STATE__.userObjects;
    const mesh=root.children[3].children[0].children[0];
    const tex=mesh.material.map;
    return {
      style:tex?.userData.psx,
      uv:Array.from(mesh.geometry.attributes.uv.array),
      color:mesh.material.color.getHexString(),
      image:tex?.image?.width,
    };
  });
  await page.evaluate(async()=>{
    const {selectMesh}=await import('/src/modules/viewport/selection.js');
    selectMesh(window.__LOWPOLY64_STATE__.userObjects.children[3].children[0]);
  });
  const original=await read();
  expect(original.style).toBe('tower');
  await page.locator('#psx-textures summary').click();
  await page.locator('#psx-pattern').selectOption('svg');
  await page.locator('#psx-mark').fill('<svg onload="bad"></svg>');
  await expect(page.locator('#psx-apply')).toBeDisabled();
  await page.locator('#psx-mark').fill('M16 1L31 30H1Z');
  await page.locator('#psx-apply').click();
  await expect.poll(async()=> (await read()).style).toBe('svg:M16 1L31 30H1Z');
  const svg=await read();
  expect(svg.color).toBe('ffffff');
  expect(svg.uv).not.toEqual(original.uv);
  await page.locator('#scene-undo').click();
  await expect.poll(read).toEqual(original);
  await page.locator('#scene-redo').click();
  await expect.poll(read).toEqual(svg);
  const stats=await page.evaluate(async()=>{
    const s=window.__LOWPOLY64_STATE__;
    const {serializeScene,deserializeScene}=await import('/src/modules/viewport/persistence.js');
    const {exportGroupBuffer}=await import('/src/modules/agent/glb-artifact.js');
    const scene=serializeScene();
    await deserializeScene(scene);
    const buf=await exportGroupBuffer(s.userObjects);
    const glb=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,20,new DataView(buf).getUint32(12,true))));
    return {embedded:glb.images.filter(img=>img.bufferView!==undefined).length,
      nearest:glb.samplers.some(sample=>sample.magFilter===9728)};
  });
  expect(stats.embedded).toBeGreaterThan(10);
  expect(stats.nearest).toBe(true);
  expect(await read()).toEqual(svg);
  expect(errors).toEqual([]);
});
