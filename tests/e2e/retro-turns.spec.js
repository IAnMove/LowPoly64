import { test, expect } from '@playwright/test';
import { limitSoftwareRendering } from './helpers/scene-rendering.js';
import { spanish } from './helpers/spanish.js';

test.use(spanish);

async function load(page,args){
  test.setTimeout(300000);
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  await page.route('**/assistant/scene',route=>{errors.push('Unexpected model request');return route.abort();});
  await limitSoftwareRendering(page);
  await page.goto('/?studio=ai&style=set',{waitUntil:'domcontentloaded'});
  await expect(page.getByRole('button',{name:'Abrir plano JSON'})).toBeVisible({timeout:110000});
  await page.locator('[data-local-plan]').setInputFiles({
    name:'turn.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({command:'compose_set',args})),
  });
  const panel=page.locator('.ai-plan'),swing=panel.locator('.ai-swing');
  const play=swing.getByRole('button',{name:'Probar giro'});
  await expect(play).toBeVisible({timeout:95000});
  return {swing,play,errors,panel};
}

test('a direct tilted solid can turn in both directions and keeps its clip in native and GLB files',async({page})=>{
  const {swing,panel,play,errors}=await load(page,{
    ground:'none',items:[{kind:'ring',label:'rim',pitch:90,x:.3,y:.3,z:.4,spokes:5}],
    swing:{axis:'yaw',degrees:360,pivot:'rim',seconds:2},
  });
  const mode=swing.locator('[name=motion]');
  await expect(mode).toHaveValue('turn');
  await swing.getByRole('button',{name:'Enfocar giro'}).click();
  await expect(panel.locator('[role=status]')).toContainText('Cámara centrada en el giro');
  await page.keyboard.press('Control+z');
  await expect(swing.locator('[name=degrees]')).toBeHidden();
  await play.click();
  const first=await page.evaluate(()=>{
    const mixer=window.__LOWPOLY64_STATE__.animationMixer;
    mixer.setTime(.5);
    return mixer.getRoot().getObjectByName('rim').rotation.y;
  });
  expect(first).toBeCloseTo(Math.PI/2,3);
  await swing.getByRole('button',{name:'Detener giro'}).click();
  await mode.selectOption('swing');
  await expect(swing.locator('[name=degrees]')).toBeVisible();
  await mode.selectOption('reverse');
  await expect(play).toBeHidden();
  await panel.getByRole('button',{name:'Aplicar en local'}).click();
  await expect(play).toBeVisible({timeout:70000});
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
      const frame=group.getObjectByName('rim');
      const points=[];
      for(let i=0;i<=8;i++){
        state.animationMixer.setTime(i/4);
        const dir=frame.position.clone().set(1,0,0).applyQuaternion(frame.quaternion);
        points.push([dir.x,dir.z,frame.position.y]);
      }
      stopAnimation();
      return points;
    });
  });
  for(const turns of proof)turns.forEach(([x,z,y],i)=>{
    expect(x).toBeCloseTo(Math.cos(Math.PI*i/4),4);
    expect(z).toBeCloseTo(Math.sin(Math.PI*i/4),4);
    expect(y).toBeCloseTo(.3,5);
  });
  expect(errors).toEqual([]);
});

test('both hands cup a hollow body while it spins without moving the feet or the face',async({page})=>{
  const {play,errors}=await load(page,{
    era:'ps2',ground:'none',
    actors:[{x:0,z:0,name:'Artisan',expression:'smile',nod:19,targets:{rightHand:'drive/bowl',leftHand:'drive/bowl'}}],
    items:[
      {def:'part',kind:'lathe',label:'bowl',x:0,z:0,material:'ceramic',wall:.01,
        profile:[[.08,0],[.17,.085],[.19,.166],[.19,.22],[.14,.29]]},
      {kind:'copy',of:'part',label:'drive',x:0,y:.96,z:.53},
    ],
    swing:{axis:'yaw',degrees:360,pivot:'drive',seconds:2},
  });
  await play.click();
  const result=await page.evaluate(()=>{
    const mixer=window.__LOWPOLY64_STATE__.animationMixer,group=mixer.getRoot();
    const actor=group.getObjectByName('Artisan');
    const tips=actor.children.filter(n=>n.name.startsWith('Yema_'));
    const sole=actor.children.find(n=>n.name.startsWith('Suela_'));
    const head=actor.getObjectByName('Cabeza');
    const follow=[sole,head,...tips];
    const world=n=>n.getWorldPosition(n.position.clone());
    mixer.setTime(0);
    const original=follow.map(world);
    let drift=0;
    for(let i=1;i<=128;i++){
      mixer.setTime(i/64);
      follow.forEach((n,j)=>{drift=Math.max(drift,world(n).distanceTo(original[j]));});
    }
    return {fingers:tips.length,drift,tilt:head.rotation.x,
      mesh:group.getObjectByName('bowl').children[0].children[0].geometry.attributes.position.count};
  });
  expect(result.mesh).toBeGreaterThan(128);
  expect(result.tilt).toBeCloseTo(19*Math.PI/180,4);
  expect(result.fingers).toBe(8);
  expect(result.drift).toBeLessThan(.00001);
  expect(errors).toEqual([]);
});
