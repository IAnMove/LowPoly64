import { test, expect } from '@playwright/test';
import { openDirect as open } from './helpers/retro-direct.js';
import { TEST_KEY, setModel } from './helpers/ai-settings.js';

const done=(page,selector,value='true')=>expect(page.locator(selector)).toHaveAttribute('aria-pressed',value,{timeout:85000});
const source=async page=>JSON.parse(await page.locator('[aria-label="Plano en JSON"]').inputValue());
const summary=page=>page.evaluate(()=>{
  const s=window.__LOWPOLY64_STATE__,c=s.camera;
  let face,mesh=0,painted=0;
  s.userObjects.traverse(o=>{
    if(!o.isMesh)return;
    mesh++;
    if(o.material.map)painted++;
    if(o.parent.name.startsWith('Rostro_')){
      const texture=o.material.map;
      const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
      // Read the complete map at native resolution. Chromium can use
      // different minification kernels for canvases and decoded PNGs.
      const {width,height}=texture.image;
      canvas.width=width;canvas.height=height;
      ctx.drawImage(texture.image,0,0);
      let signature=0;
      for(const v of ctx.getImageData(0,0,width,height).data)signature=(Math.imul(signature,31)+v)>>>0;
      face={pixels:texture.image.width,signature,flat:o.material.flatShading,filter:texture.magFilter};
    }
  });
  // The previous rig is detached while the edited plan is being rebuilt.
  const w=s.stage.lighting?.world;
  return {mesh,painted,face,theme:w?.theme,art:w?.art,distance:c.position.length()};
});

test('one direct request honors the PS2 look, character type and explicit shot even when the model chooses another',async({page})=>{
  const reply={era:'ps1',world:{art:'psx',theme:'cinder'},face:'custom',name:'Iren',outfit:'tunic',
    shot:'full',cut:'braid',visage:{eyes:1.16,age:.31,lips:.82},features:{iris:'#ff9900'}};
  const check=await open(page,'',reply);
  await page.locator('[data-profile=actor]').click();
  await page.locator('#ai-actor-mode').selectOption('portrait');
  await page.locator('#ai-console').selectOption('ps2');
  await page.locator('#ai-scene-theme').selectOption('wisp');
  const idea='Iren, una mercader del bosque. Primer plano.';
  await page.locator('#ai-brief').fill(idea);
  await page.locator('.ai-paste summary').click();
  await page.locator('[data-copy-brief]').click();
  await expect.poll(()=>page.evaluate(()=>window.__brief)).toContain('Required shot:"portrait"');
  await page.locator('[data-profile=object]').click();
  await expect(page.locator('#ai-actor-mode')).toBeHidden();
  await expect(page.locator('#ai-scene-theme')).toBeHidden();
  await page.locator('[data-profile=actor]').click();
  await expect(page.locator('#ai-actor-mode')).toHaveValue('portrait');
  await expect(page.locator('#ai-scene-theme')).toHaveValue('wisp');
  await expect(page.locator('#ai-console')).toHaveValue('ps2');
  await page.locator('#ai-brief').fill(idea);
  const frame=page.frameLocator('.ai-key-slot iframe');
  await setModel(page,{key:TEST_KEY});
  await page.locator('.ai-key-slot').evaluate(node=>node.scrollIntoView({block:'center'}));
  await expect(frame.locator('#send')).toBeEnabled({timeout:30000});
  await frame.locator('#send').hover();
  await frame.locator('#send').click({delay:80});
  await done(page,'[data-actor-shot=portrait]');
  await done(page,'[data-look=ps2]');
  await done(page,'[data-realm=wisp]');
  expect(await source(page)).toMatchObject({name:'Iren',era:'ps2',world:{art:'ps2',theme:'wisp'},shot:'portrait',visage:reply.visage});
  const sent=check().messages;
  expect(sent[0].content).toContain('world.theme to "wisp"');
  expect(sent[0].content).toContain('face:"custom"');
  expect(sent[0].content).toContain('Required shot:"portrait"');
  expect(sent[1].content).toContain('mercader del bosque');
});

test('the mobile portrait example changes camera, PS1 texture density and atmosphere locally',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  const check=await open(page,'&trial=cartographer&shot=portrait&finish=ps2');
  await done(page,'[data-actor-shot=portrait]');
  const original=await source(page),a=await summary(page);
  expect(a).toMatchObject({theme:'gothic',art:'ps2',face:{pixels:256,flat:false}});
  expect(a.mesh).toBeGreaterThan(50);
  expect(a.painted).toBeGreaterThan(20);
  for(const name of ['.ai-realms','.ai-finishes','.ai-shots']){
    expect(await page.locator(name).evaluate(el=>el.scrollWidth<=el.clientWidth+1),name).toBe(true);
  }
  for(const shot of ['bust','full']){
    const control='[data-actor-shot='+shot+']';
    await page.locator(control).click();
    await done(page,control);
    expect((await summary(page)).distance).toBeGreaterThan(a.distance);
    expect(await source(page)).toMatchObject({...original,shot});
  }
  await page.locator('[data-look=psx]').click();
  await done(page,'[data-look=psx]');
  const b=await summary(page);
  expect(b).toMatchObject({theme:'gothic',art:'psx',face:{pixels:96,flat:true}});
  expect(b.face.filter).not.toEqual(a.face.filter);
  await page.locator('[data-realm=wisp]').click();
  await done(page,'[data-realm=wisp]');
  await page.locator('[data-look=ps2]').click();
  await done(page,'[data-look=ps2]');
  const p=await source(page);
  expect(p).toMatchObject({shot:'full',world:{theme:'wisp',art:'ps2'},visage:original.visage});
  expect((await summary(page)).face).toEqual(a.face);
  check();
});

test('face proportions repaint the editable mesh and survive saving, loading and GLB export',async({page})=>{
  const check=await open(page,'&trial=keeper&shot=bust&theme=wisp');
  await done(page,'[data-actor-shot=bust]');
  const old=await summary(page);
  const slider=page.locator('.ai-wardrobe [name=visage-eyes]');
  await slider.evaluate(el=>{
    let node=el;
    while(node=node.parentElement)if(node.tagName==='DETAILS')node.open=true;
  });
  await expect(slider).toBeVisible();
  await slider.evaluate(input=>{
    input.value='1.34';
    for(const action of ['input','change'])input.dispatchEvent(new Event(action,{bubbles:true}));
  });
  await expect.poll(async()=>(await source(page)).visage.eyes).toBeCloseTo(1.34,2);
  await page.locator('.ai-plan > button').first().click();
  await expect.poll(async()=>{
    const now=await summary(page);
    return Boolean(now.art==='ps2'&&now.face&&now.face.signature!==old.face.signature);
  },{timeout:100000}).toBe(true);
  await expect.poll(async()=>(await summary(page)).face?.pixels,{timeout:65000}).toBe(256);
  const largerEyes=await summary(page);
  const gaze=page.locator('.ai-wardrobe [name=visage-gazeX]');
  await expect(gaze).toHaveValue('0');
  await gaze.evaluate(input=>{
    input.value='-.82';
    for(const action of ['input','change'])input.dispatchEvent(new Event(action,{bubbles:true}));
  });
  await expect.poll(async()=>(await source(page)).visage.gazeX).toBeCloseTo(-.82,2);
  await page.locator('.ai-plan > button').first().click();
  await expect.poll(async()=>{
    const now=await summary(page);
    return Boolean(now.art==='ps2'&&now.face&&now.face.signature!==largerEyes.face.signature);
  },{timeout:100000}).toBe(true);
  const before=await summary(page);
  expect(before.mesh).toEqual(largerEyes.mesh);
  const file=await page.evaluate(async()=>{
    const {serializeScene,deserializeScene}=await import('/src/modules/viewport/persistence.js');
    const {exportGLBToBuffer}=await import('/src/modules/viewport/export.js');
    const saved=JSON.parse(JSON.stringify(serializeScene()));
    await deserializeScene(saved);
    const {buffer}=await exportGLBToBuffer();
    const length=new DataView(buffer).getUint32(12,true);
    const gltf=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,20,length)));
    return {images:gltf.images?.length,uv:gltf.meshes.filter(m=>m.primitives.some(p=>p.attributes.TEXCOORD_0!=null)).length};
  });
  const after=await summary(page);
  expect(before.face.signature).not.toEqual(old.face.signature);
  expect(after.face).toEqual(before.face);
  expect(after.mesh).toEqual(before.mesh);
  expect(after.art).toBe('ps2');
  expect(file.images).toBeGreaterThan(6);
  expect(file.uv).toBeGreaterThan(14);
  check();
});

test('a vendor and guest use named positions, wide and cast views without changing world coordinates',async({page})=>{
  const check=await open(page);
  const input={era:'ps2',world:{art:'ps2',theme:'gothic'},camera:[1.62,1.9,5.2,0,1.6,0],fov:44,
    items:['counter 0 0 0 2.4 1 .8 label=bar','bouquet top:bar -.2 .05','arch 1 0 -3 3 6 .7 infill=glass'],
    actors:[{spot:'back:bar',u:-.45,face:'custom',outfit:'tunic',cut:'long',prop:'flower'},
      {spot:'right:bar',face:'custom',outfit:'overcoat',prop:'lantern'}]};
  await page.locator('.ai-paste summary').click();
  await page.locator('#ai-paste-json').fill(JSON.stringify(input));
  await page.locator('[data-apply-json]').click();
  await done(page,'[data-scene-shot=plan]');
  const original=await source(page);
  expect(original.actors[0].z).toBeLessThan(0);
  expect(original.actors[1].x).toBeGreaterThan(1.2);
  const cameras={};
  for(const name of ['wide','cast','plan']){
    const control='[data-scene-shot='+name+']';
    await page.locator(control).click();
    await done(page,control);
    const plan=await source(page);
    expect(plan.actors).toEqual(original.actors);
    expect(plan.items).toEqual(original.items);
    expect(plan.camera).toEqual(input.camera);
    const c=await page.evaluate(()=>{
      const camera=window.__LOWPOLY64_STATE__.camera;
      return camera.position.toArray();
    });
    cameras[name]=c;
  }
  expect(cameras.wide).not.toEqual(cameras.cast);
  for(let i=0;i<3;i++)expect(cameras.plan[i]).toBeCloseTo(input.camera[i],3);
  check();
});

test('the flower market can add two supports as an explicit reversible edit without using a key',async({page})=>{
  const check=await open(page,'&trial=market&shot=cast');
  const hint=page.locator('[data-footing]');
  const add=page.getByRole('button',{name:'Añadir postes · 0 tokens'});
  await expect(add).toBeVisible({timeout:90000});
  await expect(hint).toContainText('7, 15');
  await expect(page.locator('.ai-plan [name=light]')).toHaveValue('night');
  await expect(page.locator('.ai-plan [name=era]')).toHaveValue('ps2');
  const before=await source(page);
  const position=()=>page.evaluate(()=>window.__LOWPOLY64_STATE__.camera.position.toArray());
  const camera=await position();
  await add.click();
  await expect(page.locator('.ai-compare-views')).toBeVisible({timeout:90000});
  await expect(hint).toBeHidden();
  const after=await source(page);
  expect(after.actors).toEqual(before.actors);
  expect(after.items.slice(0,before.items.length)).toEqual(before.items);
  expect(after.items.slice(before.items.length).map(i=>i.kind)).toEqual(['lathe','lathe']);
  // OrbitControls can round-trip Cartesian coordinates through spherical angles.
  const restored=await position();
  for(let i=0;i<3;i++)expect(restored[i]).toBeCloseTo(camera[i],10);
  await page.locator('[data-revert-review]').click();
  await expect(add).toBeVisible({timeout:90000});
  expect(await source(page)).toEqual(before);
  check();
});
