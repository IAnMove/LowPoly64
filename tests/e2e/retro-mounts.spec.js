import { test, expect } from '@playwright/test';
import { limitSoftwareRendering } from './helpers/scene-rendering.js';
import { spanish } from './helpers/spanish.js';

test.use(spanish);

test('Flash plan keeps hand contact and three pieces of cargo across camera, file and wardrobe changes',async({page})=>{
  test.setTimeout(240000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',req=>{if(req.url().endsWith('/assistant/scene'))errors.push('Unexpected model request');});
  await limitSoftwareRendering(page);
  await page.goto('/?studio=ai&demo=flash-cartero',{waitUntil:'domcontentloaded'});
  const panel=page.locator('.ai-plan'),view=panel.locator('[name=view]');
  await expect(panel).toBeVisible({timeout:95000});
  const read=()=>page.evaluate(()=>{
    const root=window.__LOWPOLY64_STATE__.userObjects;
    const actor=root.getObjectByName('Goblin cartero');
    const head=actor.getObjectByName('Cabeza');
    const p=actor.children.find(c=>c.name.startsWith('Palma_'));
    const target=p.getWorldPosition(p.position.clone()).toArray();
    const tex=head.children[0].children[0].material.map;
    const sample=document.createElement('canvas');
    sample.width=tex.image.width;sample.height=tex.image.height;
    sample.getContext('2d').drawImage(tex.image,0,0);
    return {
      xyz:target.map(v=>+v.toFixed(5)),
      tips:actor.children.filter(c=>c.name.startsWith('Yema_')).length,
      cargo:actor.children.find(c=>c.name.startsWith('Carga '))?.children.length??0,
      eyes:sample.toDataURL(),head:head.scale.x,meshes:root.children.length,
    };
  });
  const a=await read();
  expect(a.xyz).toEqual([.96,1.1,.62]);
  expect(a.cargo).toBe(3);
  expect(a.tips).toBe(4);
  const apply=async()=>{
    await panel.getByRole('button',{name:'Aplicar en local'}).click();
    await expect(panel.locator('[role=status]')).toContainText('sin llamar',{timeout:30000});
  };
  await view.selectOption('face');
  await apply();
  expect(await read()).toEqual(a);
  await panel.locator('[name=snap]').selectOption('false');
  await apply();
  const raw=await read();
  expect(raw.cargo).toBe(0);
  expect(raw.meshes).toBe(a.meshes+3);
  await panel.locator('[name=snap]').selectOption('true');
  await panel.locator('.ai-wardrobe > summary').click();
  await panel.getByText('Combinar rostros',{exact:true}).click();
  const expression=panel.locator('[name=expression]');
  await expect(expression).toHaveValue('tired');
  await expression.selectOption('grin');
  await panel.getByText('Rasgos y proporciones',{exact:true}).click();
  await expect(panel.locator('[name=skinColor]')).toHaveValue('#5a7d3f');
  await panel.locator('[name=ears]').selectOption('long');
  await panel.locator('[name=headScale]').fill('1.45');
  await view.selectOption('back');
  await apply();
  const b=await read();
  expect(b.xyz).toEqual(a.xyz);
  expect(b.cargo).toBe(3);
  expect(b.head).toBe(1.45);
  expect(b.eyes).not.toBe(a.eyes);
  const res=await page.evaluate(async()=>{
    const {serializeScene,deserializeScene}=await import('/src/modules/viewport/persistence.js');
    const {glbArtifact}=await import('/src/modules/agent/glb-artifact.js');
    const json=JSON.parse(JSON.stringify(serializeScene()));
    await deserializeScene(json);
    const glb=await glbArtifact(window.__LOWPOLY64_STATE__.userObjects,'check');
    return atob(glb.data.slice(0,8)).slice(0,4);
  });
  expect(res).toBe('glTF');
  const reopened=await read();
  expect(reopened.xyz).toEqual(b.xyz);
  expect(reopened.head).toBe(1.45);
  expect(reopened.eyes===b.eyes).toBe(true);
  expect(reopened.cargo).toBe(3);
  expect(reopened.tips).toBe(4);
  expect(errors).toEqual([]);
});

test('both hands of a seated actor reach the independently chosen points in a furnished interior',async({page})=>{
  test.setTimeout(180000);
  await limitSoftwareRendering(page);
  await page.goto('/?studio=ai&demo=flash-relojera',{waitUntil:'domcontentloaded'});
  await expect(page.locator('.ai-plan')).toBeVisible({timeout:90000});
  const state=await page.evaluate(()=>{
    const root=window.__LOWPOLY64_STATE__.userObjects;
    const palms=root.getObjectByName('Relojera').children.filter(c=>c.name.startsWith('Palma_'));
    return {
      points:palms.map(p=>p.getWorldPosition(p.position.clone()).toArray().map(v=>+v.toFixed(6))),
      walls:root.getObjectByName('room')?.children.filter(p=>p.name.startsWith('Papel pintado')).length,
      robot:root.getObjectByName('crab')?.children.length,
    };
  });
  expect(state.points).toEqual([[.18,.86,.02],[-.1,.86,.1]]);
  expect(state.walls).toBe(4);
  expect(state.robot).toBe(11);
});

test('moving an assembly in the plan keeps the palm on its handle and the sole on a step',async({page})=>{
  test.setTimeout(180000);
  await limitSoftwareRendering(page);
  await page.goto('/?studio=ai&style=set',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__LOWPOLY64_READY__);
  const runs=await page.evaluate(async()=>{
    const {replay}=await import('/src/modules/retro/plan-panel.js');
    const {serializeScene,deserializeScene}=await import('/src/modules/viewport/persistence.js');
    const bar={def:'barra',kind:'beam',label:'asa',x:-.135,y:0,z:.06,end:[.135,0,.04],radius:.022};
    const stem={def:'equipo',kind:'copy',of:'barra',label:'mando',x:0,y:.06,z:.05,
      scale:.84,mirror:true,yaw:42,pitch:16,roll:-28};
    const base={kind:'copy',of:'equipo',label:'maquina',x:-.34,y:.95,z:.19,scale:1.13,roll:16,yaw:24,pitch:21};
    const step={kind:'box',label:'escalon',x:.15,z:.14,size:[.34,.14,.4]};
    const actor={name:'piloto',x:0,z:0,lean:8,targets:{rightHand:'maquina/mando/asa',leftFoot:'escalon'}};
    const out=[];
    const measure=()=>{
      const root=window.__LOWPOLY64_STATE__.userObjects;
      root.updateMatrixWorld(true);
      const body=root.getObjectByName('piloto');
      const palm=body.children.find(p=>p.name.startsWith('Palma_'));
      const centre=node=>node.getWorldPosition(node.position.clone());
      const handle=centre(root.getObjectByName('asa').children[0]);
      const sole=body.children.filter(p=>p.name.startsWith('Suela_'))[1];
      const bottom=centre(sole).y-sole.children[0].geometry.parameters.height/2;
      return {delta:centre(palm).distanceTo(handle),hand:centre(palm).toArray(),bottom,
        tips:body.children.filter(p=>p.name.startsWith('Yema_')).length};
    };
    for(const pos of [base,{...base,x:-.19,z:.27,mirror:true,yaw:-15}]){
      const data=await replay({command:'compose_set',args:{ground:'none',items:[bar,stem,pos,step],actors:[actor]}});
      const before=measure();
      await deserializeScene(JSON.parse(JSON.stringify(serializeScene())));
      out.push({contacts:data.contacts,before,after:measure()});
    }
    return out;
  });
  for(const {contacts,before,after} of runs){
    expect(contacts.map(c=>c.gap)).toEqual([0,0]);
    for(const measurement of [before,after]){
      expect(measurement.tips).toBe(4);
      expect(measurement.delta).toBeLessThan(1e-6);
      expect(measurement.bottom).toBeCloseTo(.14,6);
    }
  }
  const movement=runs[0].before.hand.map((v,i)=>runs[1].before.hand[i]-v);
  expect(Math.hypot(...movement)).toBeGreaterThan(.06);
});
