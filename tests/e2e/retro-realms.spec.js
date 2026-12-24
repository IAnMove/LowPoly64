import { test, expect } from '@playwright/test';
import { openDirect as open } from './helpers/retro-direct.js';
import { TEST_KEY, setModel } from './helpers/ai-settings.js';

const live=page=>page.evaluate(()=>{
  const s=window.__LOWPOLY64_STATE__,c=s.camera;
  const pose=arr=>arr.map(n=>Math.round(n*1e4));
  return {world:s.stage.lighting.world,
    camera:pose([...c.position.toArray(),...c.quaternion.toArray(),c.fov]),
    items:s.userObjects.children.filter(g=>Number.isInteger(g.userData.retroItemRow)).
      map(g=>[g.userData.retroItemRow,...pose(g.position.toArray())])};
});
const stage=async(page,theme,horizon)=>{
  await expect(page.locator('[data-realm='+theme+']')).toHaveAttribute('aria-pressed','true',{timeout:60000});
  await expect(page.locator('[data-scenery]')).toHaveValue(horizon,{timeout:50000});
  await expect.poll(async()=>(await live(page)).world.horizon,{timeout:20000}).toBe(horizon);
};
test('Flash plan on a phone switches palette and background without sending a request or losing camera or placement',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  const check=await open(page,'&trial=abbey');
  const before=await live(page);
  expect(before.world).toMatchObject({theme:'gothic',art:'psx',orbit:'blood'});
  expect(before.items.length).toBeGreaterThan(10);
  expect(await page.locator('.ai-realms').evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  for(const [key,horizon] of [['wisp','grove'],['cinder','caldera'],['fable','spires']]){
    await page.locator('[data-realm='+key+']').click();
    await stage(page,key,horizon);
    const shot=await live(page);
    expect(shot.items).toEqual(before.items);
    expect(shot.camera).toEqual(before.camera);
    expect(shot.world.art).toBe('psx');
  }
  await page.locator('[data-scenery]').selectOption('vault');
  await stage(page,'fable','vault');
  expect((await live(page)).world).toMatchObject({sun:'hidden',sheltered:true});
  await expect(page.locator('.ai-compare-views')).toBeVisible();
  await page.locator('[data-restore-world]').click();
  await stage(page,'gothic',before.world.horizon);
  expect(await live(page)).toEqual(before);
  check();
});

test('theme can be selected before the request, copied and sent through the sandboxed form',async({page})=>{
  const reply={era:'ps1',world:{theme:'gothic',art:'wash'},ground:'tile',
    items:['lathe 0 0 -2 profile=.5:0,.3:1,.45:1.2 label=P','candle top:P 0 0']};
  const check=await open(page,'',reply);
  const theme=page.locator('#ai-scene-theme');
  await theme.selectOption('wisp');
  await page.locator('#ai-brief').fill('Un altar renacentista con una sola vela');
  await page.locator('.ai-paste summary').click();
  await page.locator('[data-copy-brief]').click();
  await expect.poll(()=>page.evaluate(()=>window.__brief)).toContain('Required theme "wisp"');
  await page.locator('[data-profile=object]').click();
  await expect(theme).toBeHidden();
  await page.locator('[data-profile=set]').click();
  await expect(theme).toHaveValue('wisp');
  await page.locator('#ai-brief').fill('Un altar renacentista con una sola vela');
  const frame=page.frameLocator('.ai-key-slot iframe');
  await setModel(page,{key:TEST_KEY});
  const slot=page.locator('.ai-key-slot');
  await slot.evaluate(node=>node.scrollIntoView({block:'center'}));
  await expect(slot).toBeInViewport({ratio:.99});
  const button=frame.locator('#send');
  await expect(button).toBeEnabled();
  await button.hover();
  await button.click({delay:80});
  await stage(page,'wisp','grove');
  expect((await live(page)).world.art).toBe('psx');
  const request=check();
  expect(request.messages[0].content).toContain('Required theme "wisp"');
  expect(request.messages[1].content).toContain('altar renacentista');
});

// Wait for the first local compile, including any lazy-loaded modules.
// Subsequent edits are checked separately against the resulting geometry.
async function built(page){
  const progress=page.locator('.ai-progress');
  await expect(progress).toHaveAttribute('data-state',/^(done|error)$/,{timeout:165000});
  expect(await progress.getAttribute('data-state'),await progress.textContent()).toBe('done');
}

test('the optional floor proposal keeps the stack intact, undo restores its gap and no API is used',async({page})=>{
  const check=await open(page);
  await page.locator('.ai-paste summary').click();
  const base={era:'ps1',ground:'paving',world:{theme:'cinder',art:'psx'},camera:[1,1.8,5.5,0,1.2,0],
    items:['table 0 -.72 0 2 .78 1 label=T','vial top:T 0 0','arch 0 0 -4 5 4 1']};
  await page.locator('#ai-paste-json').fill(JSON.stringify(base));
  await page.locator('[data-apply-json]').click();
  await built(page);
  const advice=page.locator('[data-footing]');
  await expect(advice).toBeVisible({timeout:45000});
  await expect(advice).toContainText('1 base enterrada');
  const before=await live(page);
  await page.locator('[data-place-on-floor]').click();
  await expect(page.locator('.ai-compare-views')).toBeVisible({timeout:50000});
  await expect(advice).toBeHidden();
  const next=await live(page);
  expect(next.camera).toEqual(before.camera);
  expect(next.items.map(r=>r[2])).toEqual([0,7800,0]);
  await page.locator('[data-revert-review]').click();
  await expect(advice).toBeVisible({timeout:45000});
  expect(await live(page)).toEqual(before);
  check();
});

test('the local picker builds a genuine recording without a key',async({page})=>{
  const check=await open(page);
  const local=page.locator('[data-try-realm]');
  await page.locator('[data-realm-trial]').selectOption('shrine');
  // Keep the free action ahead of the paid iframe even when a short
  // viewport scrolls the form. A click is a real pointer interaction.
  expect(await local.evaluate(el=>el.getBoundingClientRect().bottom <
    document.querySelector('.ai-direct [data-link]').getBoundingClientRect().top)).toBe(true);
  await local.click();
  await built(page);
  await stage(page,'wisp','pines');
  expect((await live(page)).items.length).toBeGreaterThan(10);
  await expect(page.locator('.ai-outcome')).toContainText('755 tokens de salida originales');
  check();
});

test('a free scene remains local while the key form is ready on a short screen',async({page})=>{
  await page.setViewportSize({width:390,height:720});
  const check=await open(page);
  const box=page.frameLocator('.ai-key-slot iframe');
  await setModel(page,{key:TEST_KEY});
  await expect(box.locator('#send')).toBeEnabled();
  await page.locator('[data-realm-trial]').selectOption('shrine');
  const local=page.locator('[data-try-realm]');
  await local.click();
  await expect(page.locator('.ai-progress')).toHaveAttribute('data-state',/^(running|done|error)$/,{timeout:15000});
  await built(page);
  await stage(page,'wisp','pines');
  await expect(box.locator('#send')).toBeEnabled();
  check();
});

test('a direct link mixes a saved recording with an interior without a request',async({page})=>{
  const check=await open(page,'&trial=scribe&theme=cinder&horizon=vault&finish=psx');
  await stage(page,'cinder','vault');
  const state=await live(page);
  expect(state.world).toMatchObject({art:'psx',sun:'hidden',sheltered:true});
  expect(state.items.length).toBeGreaterThan(15);
  check();
});

test('native save and GLB keep real UV mapped mesh parts after a change of environment',async({page})=>{
  const check=await open(page,'&trial=abbey&theme=wisp&finish=psx');
  await stage(page,'wisp','grove');
  const snapshot=await page.evaluate(async()=>{
    const {serializeScene,deserializeScene}=await import('/src/modules/viewport/persistence.js');
    const {exportGLBToBuffer}=await import('/src/modules/viewport/export.js');
    const state=window.__LOWPOLY64_STATE__;
    const inspect=()=>{
      let textured=0,triangles=0,signature=0;
      state.userObjects.traverse(mesh=>{
        if(!mesh.isMesh)return;
        const g=mesh.geometry;
        triangles+=(g.index?.count??g.attributes.position.count)/3;
        const tex=mesh.material.map;
        if(!tex?.image||!g.attributes.uv)return;
        textured++;
        const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
        // At full size: browsers may shrink a canvas and a loaded image differently.
        canvas.width=tex.image.width;canvas.height=tex.image.height;
        ctx.drawImage(tex.image,0,0);
        for(const n of ctx.getImageData(0,0,canvas.width,canvas.height).data)signature=(Math.imul(signature,31)+n)>>>0;
      });
      return {textured,triangles,signature,theme:state.stage.lighting.world.theme,art:state.stage.lighting.world.art};
    };
    const before=inspect();
    await deserializeScene(JSON.parse(JSON.stringify(serializeScene())));
    const after=inspect(),{buffer}=await exportGLBToBuffer();
    const length=new DataView(buffer).getUint32(12,true);
    const file=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,20,length)));
    return {before,after,images:file.images?.length,uv:file.meshes.filter(m=>m.primitives.some(p=>p.attributes.TEXCOORD_0!=null)).length};
  });
  expect(snapshot.before.triangles).toBeGreaterThan(300);
  expect(snapshot.before.textured).toBeGreaterThan(20);
  expect(snapshot.before).toMatchObject({theme:'wisp',art:'psx'});
  expect(snapshot.after).toEqual(snapshot.before);
  expect(snapshot.images).toBeGreaterThan(8);
  expect(snapshot.uv).toBeGreaterThan(8);
  check();
});
