import { test, expect } from '@playwright/test';
import { limitSoftwareRendering } from './helpers/scene-rendering.js';
import { spanish } from './helpers/spanish.js';

test.use(spanish);

test('Flash plan renders textured geometry offline, switches eras and restores the original shoot',async({page})=>{
  test.setTimeout(180000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  let requests=0;
  page.on('request',req=>{if(req.url().endsWith('/assistant/scene'))requests++;});
  await limitSoftwareRendering(page);
  await page.goto('/?studio=ai&demo=flash-actor',{waitUntil:'domcontentloaded'});
  await expect(page.locator('.ai-plan')).toBeVisible({timeout:90000});
  const read=()=>page.evaluate(()=>{
    const root=window.__LOWPOLY64_STATE__.userObjects;
    let triangles=0,maps=0,face;
    root.traverse(m=>{
      if(!m.isMesh)return;
      triangles+=(m.geometry.index?.count??m.geometry.attributes.position.count)/3;
      if(m.material.map) maps++;
      if(m.parent.name.startsWith('Rostro'))face=m;
    });
    return {triangles,maps,faceWidth:face?.material.map?.image?.width,groups:root.children.length};
  });
  const original=await read();
  expect(original.groups).toBe(1);
  expect(original.faceWidth).toBe(128);
  expect(original.maps).toBeGreaterThan(10);
  await page.locator('.ai-plan [name=era]').selectOption('ps1');
  await page.locator('.ai-plan [name=shot]').selectOption('full');
  await page.locator('.ai-plan').getByRole('button',{name:'Aplicar en local'}).click();
  await expect(page.locator('.ai-plan [role=status]')).toContainText('sin llamar',{timeout:25000});
  const alternate=await read();
  expect(alternate.triangles).toBeLessThan(original.triangles);
  expect(alternate.faceWidth).toBe(64);
  await page.locator('#scene-undo').click();
  await expect.poll(read).toEqual(original);
  await page.locator('.ai-source summary').click();
  await page.locator('.ai-source textarea').fill('{"face":"invalid","outfit":"knit"}');
  await page.locator('.ai-plan').getByRole('button',{name:'Aplicar en local'}).click();
  await expect(page.locator('.ai-plan [role=status]')).toContainText('Invalid');
  expect(await read()).toEqual(original);
  await page.evaluate(async()=>{
    const {serializeScene,deserializeScene}=await import('/src/modules/viewport/persistence.js');
    const data=serializeScene();
    await deserializeScene(JSON.parse(JSON.stringify(data)));
  });
  await expect.poll(read,{timeout:25000}).toEqual(original);
  expect(requests).toBe(0);
  expect(errors).toEqual([]);
});

test('both general catalogs remain usable from the same empty editor',async({page})=>{
  test.setTimeout(180000);
  await limitSoftwareRendering(page);
  await page.goto('/?studio=ai&style=set',{waitUntil:'domcontentloaded'});
  await expect(page.locator('#ai-mode')).toHaveValue('set',{timeout:90000});
  await page.locator('#ai-brief').fill('Una dependienta de un puesto de flores.');
  await page.locator('.ai-retro-picks [data-profile=actor]').click();
  await expect(page.locator('#ai-mode')).toHaveValue('actor');
  await expect(page.locator('#ai-brief')).toHaveValue('Una dependienta de un puesto de flores.');
  const result=await page.evaluate(async()=>{
    const {propKinds}=await import('/src/modules/retro/contract.js');
    const {executeAgentCommand}=await import('/src/modules/agent/agent-command-api.js');
    const shapes={lathe:[[.2,0],[.1,1]],extrude:[[0,0],[1,0],[0,1]],pipe:[[0,0,0],[0,1,1]],
      loft:[[-.5,.4,.3,0],[.5,.3,.2,0]],sweep:[[0,0,0,.2],[0,1,1,.1]]};
    const items=propKinds.map((kind,i)=>({kind,x:i%8*10,z:Math.floor(i/8)*10,
      ...(shapes[kind]?{profile:shapes[kind]}:{}),
      ...(kind==='coil'?{size:[1,1,1]}:{}),
      ...(kind==='beam'?{end:[-2,2,6],repeat:3,step:[1,0],group:'Truss'}:{})}));
    const paths=['rail','metro','river','walk','boards','road','fence','wall','wire'].map((kind,i)=>({
      kind,points:[[i*6,-15],[i*6+5,-30],[i*6,-50]],cars:2,
    }));
    const r=await executeAgentCommand('compose_set',{items,ground:'ice',paths,era:'ps1'});
    const root=window.__LOWPOLY64_STATE__.userObjects;
    let invalid=0;
    root.traverse(m=>{
      if(m.isMesh && (!m.geometry.attributes.position.array.every(Number.isFinite) ||
        !m.geometry.attributes.uv.array.every(Number.isFinite)))invalid++;
    });
    return {ok:r.ok,error:r.error,invalid,count:root.children.length,beams:root.getObjectByName('Truss')?.children.length};
  });
  expect(result.ok,JSON.stringify(result.error)).toBe(true);
  expect(result.invalid).toBe(0);
  expect(result.beams).toBe(3);
  expect(result.count).toBeGreaterThan(40);
});
