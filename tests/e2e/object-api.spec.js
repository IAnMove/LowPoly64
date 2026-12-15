import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { compile, repair } from '../../object-api.js';
import { wheelDesign, bandDesign, printDesign } from '../fixtures/object-bridge.js';
import { printPixels } from '../../src/modules/objects/print-art.js';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('lowpoly64-lang', 'es'));
  await page.goto('/');
  await page.waitForFunction(() => window.__LOWPOLY64_READY__);
});

test('the offline plan matches the editor, saved scene, GLB and stationary supports through motion', async ({page}) => {
  test.setTimeout(150000);
  for (const input of [wheelDesign, bandDesign, {template:'windmill',parameters:{shaft:'left',blades:'3'}}]) {
    const fixed = repair(input);
    expect(fixed.ok).toBe(true);
    const expected = compile(fixed.design);
    const report = await page.evaluate(async (design) => {
      const { Box3 } = await import('/node_modules/three/build/three.module.js');
      const { insertObjectRecipe } = await import('/src/modules/viewport/json-import.js');
      const { serializeScene, deserializeScene } = await import('/src/modules/viewport/persistence.js');
      const { exportGroupBuffer } = await import('/src/modules/agent/glb-artifact.js');
      const { parseGlbGroup } = await import('/src/modules/viewport/native-gltf.js');
      const { seekAnimation, stopAnimation } = await import('/src/modules/animation/animation.js');
      const { renderObjectViews } = await import('/src/modules/objects/object-preview.js');
      const state = window.__LOWPOLY64_STATE__;
      function measure(root) {
        root.updateMatrixWorld(true);
        const box = new Box3().setFromObject(root, true);
        let triangles = 0;
        const names = [], bounds = {};
        root.traverse((node) => {
          if (!node.isMesh) return;
          const name = node.parent.userData.isPivot ? node.parent.name : node.name;
          names.push(name);
          const b = new Box3().setFromObject(node, true);
          bounds[name] = [...b.min.toArray(),...b.max.toArray()];
          triangles += (node.geometry.index?.count ?? node.geometry.attributes.position.count)/3;
        });
        return { min: box.min.toArray(), max: box.max.toArray(), triangles, names, bounds };
      }
      const first = insertObjectRecipe(design,[0,0,0]);
      const editor = measure(first);
      const scene = JSON.parse(JSON.stringify(serializeScene()));
      await deserializeScene(scene);
      const opened = state.userObjects.children.at(-1);
      const restored = measure(opened);
      const glb = await parseGlbGroup(await exportGroupBuffer(opened),'inspection.glb');
      const exported = measure(glb);
      const views = renderObjectViews(glb, 196,196).map((v) => ({ id:v.view,bytes:v.data.length }));
      const motion = [];
      if (design.motion?.target === 'tire') for (const obj of [opened,glb]) {
        const get = (name) => obj.getObjectByName(name);
        const frame = get('chassis');
        const tire = get('tire__tire');
        const before = frame.position.clone(), rotation = tire.quaternion.clone();
        const support = frame.quaternion.clone();
        seekAnimation(obj,0,0.5);
        motion.push({ angle:tire.quaternion.angleTo(rotation), displacement:frame.position.distanceTo(before),
          supportAngle:frame.quaternion.angleTo(support) });
        stopAnimation();
      }
      return { editor,restored,exported,views,motion };
    },fixed.design);
    expect(report.views.map((v) => v.id)).toEqual(['three-quarter','front','profile']);
    expect(report.views.every((v) => v.bytes > 900)).toBe(true);
    for (const [phase,measure] of Object.entries(report).slice(0,3)) {
      expect(measure.triangles,phase).toBe(expected.triangles);
      for (const side of ['min','max']) measure[side].forEach((v,i) =>
        expect(v, expected.name + ' ' + phase + ' ' + side + i).toBeCloseTo(expected.bounds[side][i],4));
      for (const piece of expected.pieces) {
        expect(measure.names, phase).toContain(piece.id);
        const values = [...piece.bounds.min,...piece.bounds.max];
        measure.bounds[piece.id].forEach((v,i) => expect(v,phase+' '+piece.id).toBeCloseTo(values[i],4));
      }
    }
    for (const pose of report.motion) {
      expect(pose.angle).toBeCloseTo(Math.PI/2,4);
      expect(pose.displacement).toBeCloseTo(0,6);
      expect(pose.supportAngle).toBeCloseTo(0,6);
    }
  }
});

test('workshop expands template IDs and repairs the embedded stripe without losing the source recipe', async ({page}) => {
  const panel = page.locator('#object-studio');
  await page.locator('#btn-object-studio').click();
  const field = panel.locator('#os-json');
  await field.fill(JSON.stringify({template:'camera'}));
  await panel.locator('[data-preview]').click();
  await expect(panel.locator('[data-stats]')).toContainText('27 ');
  expect(JSON.parse(await field.inputValue()).parts.length).toBeGreaterThan(10);
  await field.fill(JSON.stringify(bandDesign));
  await panel.locator('[data-preview]').click();
  await expect(panel.locator('[data-issues]')).toContainText('stripe');
  await panel.locator('[data-repair]').click();
  await expect(panel.locator('[data-issues]')).toBeEmpty();
  expect(JSON.parse(await field.inputValue())).toEqual(repair(bandDesign).design);
  await panel.locator('[data-undo]').click();
  expect(JSON.parse(await field.inputValue())).toEqual(bandDesign);
  await panel.locator('[data-redo]').click();
  await expect(panel.locator('[data-add]')).toBeEnabled();
});

test('compare the real original and fitted Flash drafts, including their downloaded and workshop sources', async ({page})=>{
  const errors = [];
  page.on('pageerror',err=>errors.push(err.message));
  const requests = [];
  page.on('request',req=>{
    if (req.method()==='POST' && req.url().endsWith('/scene')) requests.push(req.url());
  });
  const plans = JSON.parse(await readFile(new URL('../../src/data/psx/object-plans.json',import.meta.url)));
  const plan = plans['flash-trolebus'];
  await page.goto('/?studio=ai&demo=flash-trolebus');
  const panel = page.locator('.ai-object-plan');
  const count = () => page.evaluate(()=>window.__LOWPOLY64_STATE__.userObjects.children.map((g)=>g.children.length));
  await expect(panel).toBeVisible();
  await expect(panel.locator('[data-result]')).toContainText('33 piezas');
  await expect(panel.locator('textarea')).toHaveValue(plan.program);
  await expect(page.locator('[data-object-demos] a')).toHaveCount(4);
  await expect.poll(count).toEqual([33]);
  await panel.locator('[data-compare]').click();
  await expect(page.locator('.ai-current')).toHaveText('Entrega de Flash · 25 piezas');
  await expect.poll(count).toEqual([25]);
  await expect(panel.locator('textarea')).toHaveValue(plan.originalProgram);
  const downloading = page.waitForEvent('download');
  await panel.locator('[data-json]').click();
  const original = JSON.parse(await readFile(await (await downloading).path(),'utf8'));
  expect(original).toEqual(plan.original);
  await panel.locator('[data-compare]').click();
  await expect.poll(count).toEqual([33]);
  await expect(panel.locator('textarea')).toHaveValue(plan.program);
  await panel.locator('[data-edit]').click();
  await expect(page.locator('#object-studio [data-add]')).toBeEnabled();
  expect(JSON.parse(await page.locator('#os-json').inputValue())).toEqual(plan.design);
  await page.locator('#object-studio [data-close]').click();
  await page.locator('.ai-return').click();
  await page.locator('#scene-undo').click();
  await expect.poll(count).toEqual([25]);
  expect(requests).toEqual([]);
  expect(errors).toEqual([]);
});

test('printed faces survive JSON and are embedded in GLB with the same pixels and UVs as Node', async ({page})=>{
  const compiled=compile(printDesign);
  const result=await page.evaluate(async (design)=>{
    const { insertObjectRecipe } = await import('/src/modules/viewport/json-import.js');
    const { serializeScene, deserializeScene } = await import('/src/modules/viewport/persistence.js');
    const { exportGroupBuffer } = await import('/src/modules/agent/glb-artifact.js');
    const state=window.__LOWPOLY64_STATE__;
    const first=insertObjectRecipe(design,[0,0,0]);
    function readImage(image) {
      const canvas=document.createElement('canvas');
      const w=canvas.width=image.width, h=canvas.height=image.height;
      const ctx=canvas.getContext('2d');
      ctx.drawImage(image,0,0);
      const data=ctx.getImageData(0,0,w,h).data;
      let hash=0;
      for (const v of data) hash=(Math.imul(hash,31)+v)>>>0;
      return [w,h,hash];
    }
    const read=(obj)=>obj.children.map((pivot)=>{
      const mesh=pivot.children[0];
      return {id:pivot.name,pixels:readImage(mesh.material.map.image),uv:Array.from(mesh.geometry.attributes.uv.array)};
    });
    const initial=read(first);
    await deserializeScene(JSON.parse(JSON.stringify(serializeScene())));
    const opened=state.userObjects.children.at(-1);
    const restored=read(opened);
    const buf=await exportGroupBuffer(opened);
    const size=new DataView(buf).getUint32(12,true);
    const glb=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,20,size)));
    const images=[];
    for (const tex of glb.images) {
      const view=glb.bufferViews[tex.bufferView];
      const data=new Uint8Array(buf,28+size+(view.byteOffset || 0),view.byteLength);
      const image=await createImageBitmap(new Blob([data],{type:tex.mimeType}));
      images.push(readImage(image));
      image.close();
    }
    return {initial,restored,images};
  },printDesign);
  expect(result.restored).toEqual(result.initial);
  expect(result.images.length).toBe(4);
  for (const piece of compiled.pieces) {
    const mesh=result.initial.find((m)=>m.id===piece.id);
    const texture=compiled.materials.find((m)=>m.id===piece.material).texture;
    const pixels=printPixels(texture);
    const hash=pixels.reduce((v,x)=>(Math.imul(v,31)+x)>>>0,0);
    expect(mesh.pixels).toEqual([texture.width,texture.height,hash]);
    expect(mesh.uv).toEqual(piece.mesh.uv.flat());
    expect(result.images).toContainEqual(mesh.pixels);
  }
});

test('Flash kiosk can switch between procedural surfaces and the unadjusted recipe, then animate locally', async ({page})=>{
  const errors = [];
  page.on('pageerror',err=>errors.push(err.message));
  await page.goto('/?studio=ai&demo=flash-quiosco&detail=psx');
  const panel=page.locator('.ai-object-plan');
  await expect(panel).toBeVisible();
  const maps=()=>page.evaluate(()=>window.__LOWPOLY64_STATE__.userObjects.children[0]?.children
    .filter((child)=>child.children[0].material.map).length);
  await expect(panel.locator('[data-result]')).toContainText('752');
  const printed=await maps();
  expect(printed).toBeGreaterThan(20);
  await panel.locator('[data-detail]').click();
  await expect.poll(maps).toBe(1);
  await panel.locator('[data-compare]').click();
  await expect(page.locator('.ai-current')).toContainText('Programa de Flash');
  await expect(panel.locator('[data-detail]')).toBeHidden();
  await panel.locator('[data-compare]').click();
  await panel.locator('[data-detail]').click();
  await expect.poll(maps).toBe(printed);
  await panel.locator('[data-play]').click();
  await expect(page.locator('#object-studio [data-play-motion]')).toHaveText(/Parar/);
  const design=JSON.parse(await page.locator('#os-json').inputValue());
  expect(design.motion.pivotFace).toBe('back');
  expect(design.parts.find((p)=>p.name==='sign').print.text).toBe('PRENSA');
  expect(design.parts.find((p)=>p.name==='R1').print.face).toBe('right');
  await page.locator('#object-studio [data-close]').click();
  expect(errors).toEqual([]);
});
