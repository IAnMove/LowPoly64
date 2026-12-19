import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { exportGLB } from '../../object-api.js';
import { openDirect } from './helpers/retro-direct.js';

const panel = '.ai-object-plan';
const asset = (page, id) => openDirect(page, '&asset=' + id, undefined, panel);
async function download(page, selector) {
  const started = page.waitForEvent('download', {timeout: 60000});
  await page.locator(selector).click({timeout: 50000});
  const file = await started;
  return { name: file.suggestedFilename(), buffer: await readFile(await file.path()) };
}

test('the PS3 workshop sample offers editable and combined downloads with working fan pivots', async ({page}) => {
  const workers=[];
  page.on('worker',worker=>workers.push(worker.url()));
  const check = await asset(page, 'kestrel');
  await expect(page.locator('.ai-outcome')).toContainText('Ejemplo del taller');
  await expect(page.locator('[data-finish=ps3]')).toHaveAttribute('aria-pressed','true');
  await expect(page.locator(panel + ' textarea')).toHaveValue(/^finish\(ps3\)\nmodule engine/);
  const design = JSON.parse((await download(page, panel + ' [data-json]')).buffer);
  const file = await download(page, panel + ' [data-object-game]');
  expect(file.name).toBe('retrovisor-game.glb');
  const packed = exportGLB(design, {game:true});
  expect(file.buffer.equals(packed.glb)).toBe(true);
  expect(workers.some(url=>url.includes('object-glb-worker'))).toBe(true);
  await expect(page.locator(panel+' [data-game-lod]')).toHaveValue('0');
  expect(packed.stats).toMatchObject({materials:1, batches:3, joints:2, animations:1});
  await expect(page.locator(panel + ' [role=status]')).toContainText('3 mallas');
  await page.locator(panel + ' [data-edit]').click();
  await expect(page.locator('#os-script')).toHaveValue(/detail\(panel/);
  const again = await download(page, '#object-studio [data-game-glb]');
  expect(again.buffer.equals(file.buffer)).toBe(true);
  await page.locator('#object-studio [data-game-lod]').selectOption('2');
  const lite = await download(page, '#object-studio [data-game-glb]');
  expect(lite.name).toBe('retrovisor-game-lod2.glb');
  expect(lite.buffer.length).toBeLessThan(file.buffer.length/3);
  expect(lite.buffer.equals(exportGLB(design,{game:true,lod:2}).glb)).toBe(true);
  const editable = await download(page, '#object-studio [data-glb]');
  expect(editable.name).toBe('retrovisor-object.glb');
  expect(editable.buffer.equals(exportGLB(design).glb)).toBe(true);
  const finish = page.locator('#object-studio [data-asset-finish]');
  await finish.selectOption('ps2');
  await expect(page.locator('#object-studio [data-game-glb]')).toBeHidden();
  await expect(page.locator('#object-studio [data-game-lod]')).toBeHidden();
  await expect(page.locator('#os-script')).toHaveValue(/^finish\(ps2\)/);
  await page.locator('#object-studio [data-undo]').click();
  await expect(finish).toHaveValue('ps3');
  await expect(page.locator('#os-script')).toHaveValue(/^finish\(ps3\)/);
  await page.locator('#os-script').fill('pending=box(1)');
  await finish.selectOption('ps2plus');
  await expect(page.locator('#os-script')).toHaveValue('pending=box(1)');
  await expect(page.locator('#os-json')).toHaveValue(/"finish":\s*"ps2plus"/);
  check();
});

test('finishes switch locally on mobile and the saved project restores PBR and geometry', async ({page}) => {
  await page.setViewportSize({width:390,height:844});
  const check = await asset(page, 'mareas');
  const active = id => expect(page.locator('[data-finish='+id+']')).toHaveAttribute('aria-pressed','true',{timeout:45000});
  await active('ps2plus');
  await page.locator('[data-finish=ps2]').click();
  await active('ps2');
  await expect(page.locator(panel+' [data-object-game]')).toBeHidden();
  await page.locator('[data-realm-trial]').selectOption('lucerna');
  await page.locator('[data-try-realm]').click();
  await active('ps3');
  await expect(page.locator(panel+' [data-result]')).toContainText('Lucerna');
  expect(await page.locator('.ai-finishes').evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  const {before,after} = await page.evaluate(async () => {
    const {serializeScene, deserializeScene} = await import('/src/modules/viewport/persistence.js');
    const hash = data => data?.reduce((v,x)=>(Math.imul(v,31)+x)>>>0,0);
    const snapshot = () => window.__LOWPOLY64_STATE__.userObjects.children[0].children.map(pivot=>{
      const mesh = pivot.children[0], m = mesh.material;
      const attr = id => hash(new Uint8Array(mesh.geometry.attributes[id].array.buffer));
      return {
        name:pivot.name, surface:m.userData.gameSurface, type:m.type, roughness:m.roughness, metalness:m.metalness,
        normal:hash(m.normalMap?.image.data), orm:hash(m.roughnessMap?.image.data),
        emissive:m.emissive?.getHex(), reflection:Boolean(m.envMap),
        position:attr('position'), uv:attr('uv'), shading:attr('normal'),
      };
    });
    const before = snapshot();
    await deserializeScene(JSON.parse(JSON.stringify(serializeScene())));
    return {before,after:snapshot()};
  });
  expect(before).toHaveLength(16);
  expect(before.every(row=>row.type==='MeshStandardMaterial' && row.reflection)).toBe(true);
  expect(before.some(row=>row.normal && row.orm && row.surface.decorated)).toBe(true);
  expect(before.some(row=>row.emissive)).toBe(true);
  expect(after).toEqual(before);
  check();
});

test('a saved Flash portrait can switch between both game looks without another request', async ({page})=>{
  const check = await openDirect(page,'&trial=queen&shot=portrait&finish=ps3');
  const summary = () => page.evaluate(()=>{
    const rows=[];
    window.__LOWPOLY64_STATE__.userObjects.traverse(mesh=>{
      if(!mesh.isMesh) return;
      const m = mesh.material;
      if(m.userData.gameSurface) rows.push([m.userData.gameSurface.look,m.userData.gameSurface.kind,!!m.normalMap]);
    });
    return rows;
  });
  await expect(page.locator('[data-look=ps3]')).toHaveAttribute('aria-pressed','true');
  const third=await summary();
  expect(third.some(([look,kind,bump])=>look==='ps3' && kind==='skin' && bump)).toBe(true);
  expect(third.some(([,kind])=>kind==='metal')).toBe(true);
  const local = await page.evaluate(async () => {
    const {saveToLocalStorage} = await import('/src/modules/viewport/persistence.js');
    const {savedScene} = await import('/src/modules/viewport/scene-slot.js');
    await saveToLocalStorage();
    return {slot:localStorage.getItem('lowpoly64-scene')?.length, size:(await savedScene())?.length};
  });
  expect(local.size).toBeGreaterThan(5*1024*1024);
  expect(local.slot).toBeLessThan(120);
  await page.locator('[data-look=ps2plus]').click();
  await expect(page.locator('[data-look=ps2plus]')).toHaveAttribute('aria-pressed','true',{timeout:60000});
  const second=await summary();
  expect(second.length).toBeGreaterThan(10);
  expect(second.every(([look,,bump])=>look==='ps2plus' && !bump)).toBe(true);
  // Drop the previous renderer and JS state. Only the local save remains.
  await page.goto('/?studio=ai&provider=deepseek',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__LOWPOLY64_READY__,null,{timeout:90000});
  expect(await summary()).toEqual([]);
  const exported=await page.evaluate(async()=>{
    const {loadFromLocalStorage} = await import('/src/modules/viewport/persistence.js');
    const {exportGLBToBuffer} = await import('/src/modules/viewport/export.js');
    window.confirm=()=>true;
    await loadFromLocalStorage();
    const {buffer}=await exportGLBToBuffer();
    const length=new DataView(buffer).getUint32(12,true);
    const doc=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,20,length)));
    const primitives=doc.meshes.flatMap(m=>m.primitives).filter(p=>doc.materials[p.material].normalTexture);
    return { count:primitives.length, tangents:primitives.every(p=>Number.isInteger(p.attributes.TANGENT)),
      strength:doc.extensionsUsed?.includes('KHR_materials_emissive_strength')??false };
  });
  expect(await summary()).toEqual(third);
  expect(exported.count).toBeGreaterThan(10);
  expect(exported.tangents).toBe(true);
  expect(exported.strength).toBe(false);
  check();
});

test('pasting a plan disables paid submissions and keeps the selected game look and tab credential',async({page})=>{
  const check=await openDirect(page);
  await page.locator('[data-profile=object]').click();
  await page.locator('#ai-brief').fill('Un faro de cobre');
  await page.locator('#ai-console').selectOption('ps3');
  const frame=page.frameLocator('.ai-key-slot iframe');
  const send=frame.locator('#send');
  await frame.locator('#key').fill('sk-retrovisor-fictitious-test-only');
  await expect(send).toBeEnabled();
  await page.locator('.ai-paste summary').click();
  await expect(page.locator('.ai-direct')).toHaveAttribute('inert','');
  await expect(page.locator('.ai-key-slot iframe')).toBeHidden();
  await expect(send).toBeDisabled();
  const json=page.locator('#ai-paste-json');
  await json.fill('{"name":"borrador del objeto"}');
  await page.locator('[data-profile=actor]').click();
  await expect(page.locator('.ai-key-slot iframe')).toBeVisible();
  await expect(json).toHaveValue('');
  await page.locator('[data-profile=object]').click();
  await expect(page.locator('.ai-paste')).not.toHaveAttribute('open','');
  await page.locator('.ai-paste summary').click();
  await expect(json).toHaveValue('{"name":"borrador del objeto"}');
  await json.fill(JSON.stringify({name:'Faro',program:[
    'base=cylinder(.9,.2) | material(metal)',
    'tower=bevel(.64,1,.65) | top(base) | paint(#AD5A21) | detail(vents,4)',
  ]}));
  await page.locator('[data-apply-json]').click();
  await expect(page.locator(panel)).toBeVisible({timeout:45000});
  await expect(page.locator('[data-finish=ps3]')).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('.ai-paste')).not.toHaveAttribute('open','');
  await expect(send).toBeEnabled();
  await expect(frame.locator('#key')).toHaveValue('');
  await expect(page.locator(panel+' textarea')).toHaveValue(/^finish\(ps3\)/);
  check();
});

test('a later small save supersedes a pending large one and a failed replacement keeps the last good save',async({page})=>{
  const check=await openDirect(page);
  const result=await page.evaluate(async()=>{
    const {savedScene,storeScene} = await import('/src/modules/viewport/scene-slot.js');
    const large=JSON.stringify({name:'large',data:'x'.repeat(6*1024*1024)});
    const small=JSON.stringify({name:'small'});
    await Promise.all([storeScene(large),storeScene(small)]);
    const before=localStorage.getItem('lowpoly64-scene');
    const native=Storage.prototype.setItem;
    let rejected=false;
    try {
      Storage.prototype.setItem=function(key,value){
        if(key==='lowpoly64-scene')throw new DOMException('Full','QuotaExceededError');
        return native.call(this,key,value);
      };
      await storeScene(large);
    } catch { rejected=true; }
    finally {Storage.prototype.setItem=native;}
    return {rejected,old:before===small,intact:(await savedScene())===small};
  });
  expect(result).toEqual({rejected:true,old:true,intact:true});
  check();
});
