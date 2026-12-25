import { test, expect } from '@playwright/test';
import { limitSoftwareRendering } from './helpers/scene-rendering.js';
import { spanish } from './helpers/spanish.js';

test.use(spanish);

test('a linked grip plays in the AI panel and survives the editor and an animated GLB',async({page})=>{
  test.setTimeout(300000);
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  page.on('request',req=>{if(req.url().includes('/assistant/scene'))errors.push('Unexpected model request');});
  await limitSoftwareRendering(page);
  await page.goto('/?studio=ai&demo=flash-cartero&motion=local',{waitUntil:'domcontentloaded'});
  const panel=page.locator('.ai-plan'),swing=panel.locator('.ai-swing');
  const play=swing.getByRole('button',{name:'Probar giro'});
  await expect(play).toBeVisible({timeout:135000});
  await expect(page.locator('.ai-usage')).toBeHidden();
  await expect(swing.locator('[name=pivot]')).toHaveValue('bici/direccion');
  await play.click();
  const stats=await page.evaluate(()=>{
    const state=window.__LOWPOLY64_STATE__,mixer=state.animationMixer,group=mixer.getRoot();
    const bar=group.getObjectByName('manillar').children[0];
    const hand=group.getObjectByName('Goblin cartero').children.find(o=>o.name.startsWith('Palma_'));
    const at=node=>node.getWorldPosition(node.position.clone());
    mixer.setTime(0);
    const original=at(hand);
    const foot=group.getObjectByName('Goblin cartero').children.find(o=>o.name.startsWith('Suela_'));
    const boot=at(foot);
    const out={shift:0,gap:0,shoe:0};
    for(let i=0;i<257;i++){
      mixer.setTime(i/64);
      out.shift=Math.max(out.shift,original.distanceTo(at(hand)));
      out.gap=Math.max(out.gap,at(hand).distanceTo(at(bar)));
      out.shoe=Math.max(out.shoe,boot.distanceTo(at(foot)));
    }
    return out;
  });
  expect(stats.shift).toBeGreaterThan(.08);
  expect(stats.gap).toBeLessThan(.0001);
  expect(stats.shoe).toBeLessThan(1e-6);
  await swing.getByRole('button',{name:'Detener giro'}).click();
  await swing.locator('[name=degrees]').fill('23');
  await swing.locator('[name=seconds]').fill('3');
  await swing.locator('[name=seconds]').press('Tab');
  await expect(play).toBeHidden();
  await panel.getByRole('button',{name:'Aplicar en local'}).click();
  await expect(play).toBeVisible({timeout:50000});
  const proof=await page.evaluate(async()=>{
    const {serializeScene,deserializeScene}=await import('/src/modules/viewport/persistence.js');
    const {exportGroupBuffer}=await import('/src/modules/agent/glb-artifact.js');
    const {parseGlbGroup}=await import('/src/modules/viewport/native-gltf.js');
    const {playAnimation,stopAnimation}=await import('/src/modules/animation/animation.js');
    const state=window.__LOWPOLY64_STATE__;
    await deserializeScene(JSON.parse(JSON.stringify(serializeScene())));
    const opened=state.userObjects.children[0];
    const loaded=await parseGlbGroup(await exportGroupBuffer(state.userObjects));
    return [opened,loaded].map(group=>{
      playAnimation(group);
      const duration=group.userData.animationClips[0].duration;
      const front=group.getObjectByName('direccion'),bar=group.getObjectByName('manillar').children[0];
      let hand;
      group.traverse(o=>{if(!hand&&o.name.startsWith('Palma_'))hand=o;});
      const at=node=>node.getWorldPosition(node.position.clone());
      state.animationMixer.setTime(duration/4);
      const result={duration,angle:front.rotation.y*180/Math.PI,gap:at(hand).distanceTo(at(bar))};
      stopAnimation();
      return result;
    });
  });
  for(const sample of proof){
    expect(sample.duration).toBe(3);
    expect(sample.angle).toBeCloseTo(23,4);
    expect(sample.gap).toBeLessThan(.00001);
  }
  expect(errors).toEqual([]);
});

test('out-of-reach turns leave a static, editable model and expose the offending contact',async({page})=>{
  test.setTimeout(180000);
  await limitSoftwareRendering(page);
  await page.goto('/?studio=ai&style=set',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__LOWPOLY64_READY__);
  const result=await page.evaluate(async()=>{
    const {replay}=await import('/src/modules/retro/plan-panel.js');
    const info=await replay({command:'compose_set',args:{
      swing:{pivot:'arm',degrees:90},ground:'none',
      items:[{kind:'beam',def:'ctrl',x:-.1,y:.3,z:-.49,end:[.1,.3,-.49],label:'grip',radius:.02},
        {kind:'copy',of:'ctrl',x:-.23,y:1,z:.66,label:'arm',yaw:0}],
      actors:[{name:'Pilot',x:0,z:0,targets:{rightHand:'arm/grip'}}],
    }});
    return {info,count:window.__LOWPOLY64_STATE__.userObjects.children.length};
  });
  expect(result.info.contacts[0].gap).toBe(0);
  expect(result.count).toBe(2);
  expect(result.info.swing).toMatchObject({status:'static',reason:'reach',limb:'rightHand'});
});

test('the Flash driver demo follows the red knob throughout a full cycle without a model request',async({page})=>{
  test.setTimeout(240000);
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  page.on('request',req=>{if(req.url().includes('/assistant/scene'))errors.push('Unexpected model request');});
  await limitSoftwareRendering(page);
  await page.goto('/?studio=ai&demo=flash-maquinista',{waitUntil:'domcontentloaded'});
  const panel=page.locator('.ai-plan'),swing=panel.locator('.ai-swing');
  const play=swing.getByRole('button',{name:'Probar giro'});
  await expect(play).toBeVisible({timeout:145000});
  await expect(swing.locator('[name=pivot]')).toHaveValue('lever');
  await expect(swing.locator('[name=axis]')).toHaveValue('roll');
  await expect(swing.locator('[name=seconds]')).toHaveValue('2.4');
  await expect(page.locator('.ai-usage')).toBeVisible();
  const camera=()=>page.evaluate(()=>window.__LOWPOLY64_STATE__.camera.position.toArray());
  const original=await camera();
  await play.click();
  await swing.getByRole('button',{name:'Enfocar acción'}).click();
  await expect(panel.locator('[role=status]')).toContainText('Cámara centrada en el gesto.');
  await expect(swing.getByRole('button',{name:'Detener giro'})).toBeVisible();
  expect(await camera()).not.toEqual(original);
  const result=await page.evaluate(()=>{
    const mixer=window.__LOWPOLY64_STATE__.animationMixer,root=mixer.getRoot();
    const actor=root.getObjectByName('Maquinista'),grip=root.getObjectByName('grip');
    const hand=actor.children.find(c=>c.name.startsWith('Palma_'));
    const at=node=>node.getWorldPosition(node.position.clone());
    const samples=[];
    const camera=window.__LOWPOLY64_STATE__.camera;
    camera.updateMatrixWorld(true);
    let extent=0;
    for(let i=0;i<=144;i++){
      mixer.setTime(i/60);
      samples.push({position:at(hand),gap:Math.abs(at(hand).distanceTo(at(grip))-.0775)});
      for(const node of [hand,grip,actor.getObjectByName('Cabeza')]){
        const v=at(node).project(camera);
        extent=Math.max(extent,Math.abs(v.x),Math.abs(v.y));
      }
    }
    return {
      extent,tracks:root.userData.animationClips[0].tracks.length,
      tips:actor.children.filter(c=>c.name.startsWith('Yema_')).length,
      maxGap:Math.max(...samples.map(s=>s.gap)),
      span:samples[36].position.distanceTo(samples[108].position),
      loop:samples[0].position.distanceTo(samples.at(-1).position),
    };
  });
  expect(result.maxGap).toBeLessThan(.0001);
  expect(result.span).toBeGreaterThan(.32);
  expect(result.loop).toBeLessThan(1e-5);
  await swing.getByRole('button',{name:'Detener giro'}).click();
  expect(result.extent).toBeLessThan(.95);
  await page.keyboard.press('Control+z');
  const restored=await camera();
  for(let i=0;i<3;i++)expect(restored[i]).toBeCloseTo(original[i],5);
  expect(result.tips).toBe(4);
  expect(result.tracks).toBeGreaterThan(13);
  await panel.locator('[name=snap]').selectOption('true');
  await panel.getByRole('button',{name:'Aplicar en local'}).click();
  await expect(panel.locator('[role=status]')).toContainText('Carriles ajustados al apoyo de las ruedas (2)',{timeout:65000});
  await expect(play).toBeVisible();
  const rails=await page.evaluate(()=>{
    const groups=window.__LOWPOLY64_STATE__.userObjects.children;
    return groups.filter(c=>c.name==='Carril').map(g=>{
      const geo=g.children[0].children[0].geometry;
      geo.computeBoundingBox();
      return geo.boundingBox.max.y;
    });
  });
  expect(rails).toHaveLength(2);
  for(const height of rails)expect(height).toBeCloseTo(.1,6);
  expect(errors).toEqual([]);
});
