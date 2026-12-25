import { readFile } from 'node:fs/promises';
import { test, expect } from '@playwright/test';
import { limitSoftwareRendering } from './helpers/scene-rendering.js';
import { spanish } from './helpers/spanish.js';

test.use(spanish);

async function open(page,demo){
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.route('**/assistant/scene',route=>{errors.push('Unexpected model request');return route.abort();});
  await limitSoftwareRendering(page);
  await page.goto('/?studio=ai&demo='+demo,{waitUntil:'domcontentloaded'});
  const panel=page.locator('.ai-plan');
  await expect(panel).toBeVisible({timeout:95000});
  return {panel,errors};
}

const measure=page=>page.evaluate(()=>{
  const {userObjects:root,camera,orbitControls}=window.__LOWPOLY64_STATE__;
  root.updateMatrixWorld(true);
  const actor=root.getObjectByName('cartero_goblin');
  const at=node=>node.getWorldPosition(node.position.clone()).toArray();
  const part=name=>actor.children.find(c=>c.name.startsWith(name+'_'));
  const heights=node=>{
    const values=[];
    node.traverse(m=>{
      if(!m.isMesh)return;
      const pos=m.geometry.attributes.position,p=m.position.clone();
      for(let i=0;i<pos.count;i++)values.push(p.fromBufferAttribute(pos,i).applyMatrix4(m.matrixWorld).y);
    });
    return values;
  };
  const top=Math.max(...heights(part('Mochila')));
  const mail=actor.getObjectByName('mail');
  return {
    gaze:[...camera.position.toArray(),...orbitControls.target.toArray()].map(v=>+v.toFixed(5)),
    hand:at(part('Palma')).map(v=>+v.toFixed(6)),foot:at(part('Suela')),
    tips:actor.children.filter(c=>c.name.startsWith('Yema_')).length,
    letters:mail.children.slice(0,5).filter(c=>Math.min(...heights(c))<=top).length,
    gap:Math.min(...heights(root.getObjectByName('saddle')))-Math.max(...heights(root.getObjectByName('bike_seat_tube'))),
    paving:root.getObjectByName('Suelo').children[0].children[0].material.map.image.width,
    visor:actor.getObjectByName('Cabeza').children.some(node=>node.name.startsWith('Insignia_')),
  };
});

test('compare and save the fitted plan without changing the Flash source or making a request',async({page})=>{
  test.setTimeout(240000);
  const {panel,errors}=await open(page,'flash-reparto');
  const fits=panel.locator('.ai-fits'),source=panel.locator('textarea'),status=panel.locator('[role=status]');
  const original=JSON.parse(await source.inputValue());
  const first=await measure(page);
  expect(first).toMatchObject({hand:[-.24,.99,.42],letters:5,tips:4,visor:true,paving:256});
  expect(first.gap).toBeLessThan(0);
  await fits.locator('summary').click();
  await expect(fits.locator('li')).toHaveCount(3);
  await expect(fits).toContainText('4,4 cm');
  await expect(fits).toContainText('35°');
  for(let i=0;i<3;i++)await fits.locator('li button').nth(i).click();
  const zoom=await measure(page);
  expect(zoom.gaze).not.toEqual(first.gaze);
  const done=page.waitForEvent('download');
  await fits.getByRole('button',{name:'Descargar plano ajustado'}).click();
  const path=await (await done).path();
  const saved=JSON.parse(await readFile(path,'utf8'));
  expect(saved.command).toBe('compose_set');
  expect(saved.args.actors[0].twist).toBe(35);
  expect(saved.args.actors[0].attach[0].offset[1]).toBeLessThan(0);
  expect(saved.args.items[0].profile).not.toEqual(original.items[0].profile);
  expect(JSON.parse(await source.inputValue())).toEqual(original);
  await fits.getByRole('button',{name:'Ver sin ajustes'}).click();
  await expect(status).toContainText('por 4 cm',{timeout:35000});
  const raw=await measure(page);
  expect(raw.gaze).toEqual(zoom.gaze);
  expect(raw.foot).toEqual(first.foot);
  expect(raw.letters).toBe(0);
  expect(raw.gap).toBeCloseTo(.04426,4);
  expect(Math.hypot(...raw.hand.map((v,i)=>v-first.hand[i]))).toBeCloseTo(.04006,4);
  await fits.getByRole('button',{name:'Ver con ajustes'}).click();
  await expect(status).toContainText('3 ajustes',{timeout:35000});
  expect(await measure(page)).toEqual(zoom);
  expect(JSON.parse(await source.inputValue())).toEqual(original);
  const magic=await page.evaluate(async()=>{
    const {serializeScene,deserializeScene}=await import('/src/modules/viewport/persistence.js');
    const {glbArtifact}=await import('/src/modules/agent/glb-artifact.js');
    await deserializeScene(JSON.parse(JSON.stringify(serializeScene())));
    const glb=await glbArtifact(window.__LOWPOLY64_STATE__.userObjects,'local');
    return atob(glb.data.slice(0,8)).slice(0,4);
  });
  expect(magic).toBe('glTF');
  expect(await measure(page)).toEqual(zoom);
  const chooser=page.locator('[data-local-plan]');
  await expect(page.getByRole('button',{name:'Abrir plano JSON'})).toBeVisible();
  await chooser.setInputFiles({name:'invalid.json',mimeType:'application/json',
    buffer:Buffer.from(JSON.stringify({command:'clear_scene',args:{confirm:true}}))});
  await expect(page.locator('.ai-outcome')).toContainText('Elige un plano');
  expect(await measure(page)).toEqual(zoom);
  await chooser.setInputFiles({name:'ajustado.json',mimeType:'application/json',buffer:await readFile(path)});
  await expect(page.locator('.ai-outcome')).toContainText('Abierto sin llamar',{timeout:35000});
  expect(JSON.parse(await source.inputValue())).toEqual(saved.args);
  await expect(fits).toBeHidden();
  expect(await measure(page)).toEqual(first);
  await panel.locator('.ai-source summary').click();
  const another=page.waitForEvent('download');
  await panel.getByRole('button',{name:'Descargar este plano'}).click();
  expect(JSON.parse(await readFile(await (await another).path(),'utf8'))).toEqual(saved);
  await panel.locator('.ai-wardrobe > summary').click();
  await panel.locator('[name=outfit]').selectOption('coverall');
  await panel.locator('[name=hat]').selectOption('flat');
  await panel.locator('[name=era]').selectOption('ps1');
  await panel.getByRole('button',{name:'Aplicar en local'}).click();
  await expect(status).toContainText('sin llamar',{timeout:35000});
  expect(await measure(page)).toMatchObject({hand:first.hand,letters:5,tips:4,visor:false,paving:128});
  expect(errors).toEqual([]);
});

test('the Flash cabin preserves the spherical grip and planted boot through a full cycle',async({page})=>{
  test.setTimeout(225000);
  const {panel,errors}=await open(page,'flash-cabina');
  await expect(panel.locator('.ai-fits')).toBeHidden();
  await panel.getByRole('button',{name:'Enfocar acción'}).click();
  await panel.getByRole('button',{name:'Probar giro'}).click();
  const stats=await page.evaluate(()=>{
    const mixer=window.__LOWPOLY64_STATE__.animationMixer,root=mixer.getRoot();
    const actor=root.getObjectByName('maquinista'),grip=root.getObjectByName('grip');
    const part=name=>actor.children.find(o=>o.name.startsWith(name+'_'));
    const at=node=>node.getWorldPosition(node.position.clone());
    mixer.setTime(0);
    // The last frame on screen may belong to another moment of the turn.
    root.updateMatrixWorld(true);
    const hand=part('Palma'),foot=part('Suela');
    const first=at(hand),shoe=at(foot);
    const camera=window.__LOWPOLY64_STATE__.camera;
    camera.updateMatrixWorld(true);
    const pivot=at(root.getObjectByName('lever')).project(camera);
    const fingertips=actor.children.filter(o=>o.name.startsWith('Yema_')&&o.children[0]?.geometry.type==='SphereGeometry');
    const contacts=fingertips.map(o=>{
      const mesh=o.children[0],p=mesh.position.clone();
      const vertices=mesh.geometry.attributes.position;
      let height=Infinity;
      for(let i=0;i<vertices.count;i++)
        height=Math.min(height,p.fromBufferAttribute(vertices,i).applyMatrix4(mesh.matrixWorld).y);
      return height;
    });
    let error=0,distance=0,drift=0;
    for(let i=0;i<=204;i++){
      mixer.setTime(i/60);
      error=Math.max(error,Math.abs(at(hand).distanceTo(at(grip))-.0775));
      distance=Math.max(distance,first.distanceTo(at(hand)));
      drift=Math.max(drift,shoe.distanceTo(at(foot)));
    }
    return {error,distance,drift,contacts,loop:first.distanceTo(at(hand)),pivot:Math.max(Math.abs(pivot.x),Math.abs(pivot.y))};
  });
  expect(stats.contacts).toHaveLength(4);
  for(const height of stats.contacts)expect(height).toBeCloseTo(.983,5);
  expect(stats.pivot).toBeLessThan(.87);
  expect(stats.error).toBeLessThan(.0001);
  expect(stats.distance).toBeGreaterThan(.13);
  expect(stats.drift).toBeLessThan(1e-6);
  expect(stats.loop).toBeLessThan(1e-6);
  expect(errors).toEqual([]);
});

test('a short local plan can use one table label for both hands and keeps a typed brief',async({page})=>{
  test.setTimeout(150000);
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.route('**/assistant/scene',route=>{errors.push('Unexpected model request');return route.abort();});
  await limitSoftwareRendering(page);
  await page.goto('/?studio=ai&style=set',{waitUntil:'domcontentloaded'});
  const field=page.locator('#ai-brief'),panel=page.locator('.ai-plan');
  await expect(page.getByRole('button',{name:'Abrir plano JSON'})).toBeVisible({timeout:80000});
  expect(await field.inputValue()).toBeTruthy();
  const load=async args=>page.locator('[data-local-plan]').setInputFiles({
    name:'mesa.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({command:'compose_set',args})),
  });
  const actor={x:0,z:0,outfit:'overalls',sleeves:'rolled',targets:{rightHand:'mesa',leftHand:'mesa'}};
  const items=[{kind:'table',label:'mesa',x:0,z:.75}];
  await load({items,actors:[actor]});
  await expect(panel.locator('.ai-fits summary')).toContainText('1 ajuste',{timeout:35000});
  await expect(field).toHaveValue('');
  await expect(page.locator('.ai-generate')).toBeDisabled();
  const tips=()=>page.evaluate(()=>{
    const root=window.__LOWPOLY64_STATE__.userObjects;
    const pads=[];
    root.updateMatrixWorld(true);
    root.traverse(o=>{
      if(!o.name.startsWith('Yema_'))return;
      const mesh=o.children[0],p=mesh.position.clone(),positions=mesh.geometry.attributes.position;
      let y=Infinity;
      for(let i=0;i<positions.count;i++)y=Math.min(y,p.fromBufferAttribute(positions,i).applyMatrix4(mesh.matrixWorld).y);
      pads.push({x:o.getWorldPosition(o.position.clone()).x,y});
    });
    return pads;
  });
  const first=await tips();
  expect(first).toHaveLength(8);
  expect(first.filter(p=>p.x<0)).toHaveLength(4);
  for(const p of first)expect(p.y).toBeCloseTo(.76,5);
  await field.fill('Quiero otra luz en esta escena');
  await load({items:[{...items[0],kind:'counter'}],actors:[actor]});
  await expect(panel.locator('.ai-fits')).toBeHidden({timeout:35000});
  await expect(field).toHaveValue('Quiero otra luz en esta escena');
  const second=await tips();
  expect(second).toHaveLength(8);
  for(const p of second)expect(p.y).toBeCloseTo(1.05,5);
  expect(errors).toEqual([]);
});

test('the 3D canvas follows the AI dock on mobile and keeps the PSX buffer',async({page})=>{
  test.setTimeout(155000);
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.route('**/assistant/scene',route=>{errors.push('Unexpected model request');return route.abort();});
  await limitSoftwareRendering(page);
  await page.setViewportSize({width:390,height:824});
  await page.goto('/?studio=ai&style=set',{waitUntil:'domcontentloaded'});
  const library=page.locator('.ai-library');
  await expect(library).toBeVisible({timeout:80000});
  const check=async (psx=false)=>{
    await expect.poll(()=>page.evaluate(pixelated=>{
      const s=window.__LOWPOLY64_STATE__,c=document.querySelector('#canvas'),v=document.querySelector('#viewport');
      const box=v.getBoundingClientRect(),display=c.getBoundingClientRect();
      const ready=!!s?.camera && Math.abs(s.camera.aspect-v.clientWidth/v.clientHeight)<1e-6;
      const button=document.querySelector('.ai-generate').getBoundingClientRect();
      const b=document.querySelector('[data-load-plan]').getBoundingClientRect();
      const top=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2);
      const ratio=s.renderer.getPixelRatio();
      const buffer=pixelated ? c.width===320&&c.height===240 :
        c.width===Math.floor(v.clientWidth*ratio)&&c.height===Math.floor(v.clientHeight*ratio);
      return {ready,buffer,visible:button.bottom<=innerHeight&&top?.hasAttribute('data-load-plan'),
        fits:Math.abs(display.width-box.width)<1&&Math.abs(display.height-box.height)<1};
    },psx)).toEqual({ready:true,buffer:true,visible:true,fits:true});
  };
  await check();
  await library.locator('summary').click();
  const books=['flash-views','flash-worlds','flash-motion','flash-trials','retro-plans'];
  const keys=['flash-cartero&motion=local','flash-street','neon'];
  for(const name of books){
    const file=new URL('../../src/data/psx/'+name+'.json',import.meta.url);
    keys.push(...Object.keys(JSON.parse(await readFile(file,'utf8'))));
  }
  const links=library.getByRole('link');
  await expect(links).toHaveCount(keys.length);
  const destinations=await links.evaluateAll(list=>list.map(el=>el.getAttribute('href')));
  expect(destinations.sort()).toEqual(keys.map(key=>'?studio=ai&demo='+key).sort());
  for(const [name,id] of [['Alfarera','alfarera'],['Mecánico','mecanico'],['Molino','molino'],
    ['Mercado','mercado'],['Teatro','teatro'],['Andén','anden'],['Armario','vitrina']]){
    const example=library.getByRole('link',{name});
    await expect(example).toBeVisible();
    await expect(example).toHaveAttribute('href','?studio=ai&demo=flash-'+id);
  }
  await expect(library.getByRole('link',{name:/Reparto en bici/})).toBeVisible();
  await library.locator('summary').click();
  const toggle=()=>page.evaluate(async()=>(await import('/src/modules/viewport/retro-effects.js')).toggleLowRes());
  expect(await toggle()).toBe(true);
  await page.setViewportSize({width:1370,height:820});
  await check(true);
  expect(await toggle()).toBe(false);
  await check();
  // Change just the dock (no synthetic window resize).
  await page.locator('#ai-workspace').evaluate(el=>{el.style.width='480px';});
  await check();
  expect(errors).toEqual([]);
});
