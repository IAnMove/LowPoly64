import { NearestFilter } from 'three';
import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { limitSoftwareRendering } from './helpers/scene-rendering.js';
import { prepareDirect } from '../../src/modules/agent/deepseek-plan.js';
import { compile, exportGLB } from '../../object-api.js';
import { compileWorkshop } from '../../src/modules/objects/workshop.js';
import { printPixels } from '../../src/modules/objects/print-art.js';

const source={name:'Luz de muelle',program:[
  'case=bevel(1.18,.32,.78) | paint(#285661)',
  'stand=box(.52,.11,.45) | top(case) | material(wood)',
  'brass=profile(.47,.68,.45,.86,1,.6) | top(stand) | paint(#E1A339)',
  'orb=sphere(.4) | top(brass) | paint(#55BEEB) | material(glass)',
  'tip=form(.5,.2,.44,.96,.52,.12,.43) | top(orb) | paint(#D15A34) | eyes(#265549,.38,.1,.42,.3,.1) | mouth(#723643,-.45,.42,.1,.09)',
  'wire=rod(stand,tip,.05,.024) | paint(#675446)',
  'sash=band(brass,.7,.85) | paint(#3F5192)',
  'badge=box(.52,.18,.04) | front(case) | print(sign,PORT)',
  'vent=box(.44,.16,.03) | back(case) | paint(#51213B)',
]};
const panel='.ai-object-plan';
const hash=data=>data.reduce((v,x)=>(Math.imul(v,31)+x)>>>0,0);

async function open(page,suffix='',ready=panel,input=source) {
  test.setTimeout(180000);
  await limitSoftwareRendering(page);
  await page.addInitScript(()=>{ if(window===window.top) localStorage.setItem('lowpoly64-lang','es'); });
  const origin=new URL(test.info().project.use.baseURL).origin;
  const errors=[],posts=[];
  page.on('pageerror',err=>errors.push(err.message));
  await page.route('**/*',async route=>{
    const req=route.request();
    if(req.method()==='POST') posts.push(req.url());
    if(new URL(req.url()).origin!==origin || req.method()==='POST') return route.abort();
    return route.continue();
  });
  await page.goto('/?studio=ai&provider=deepseek'+suffix,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__LOWPOLY64_READY__,null,{timeout:90000});
  if(!suffix) {
    await page.locator('[data-profile=object]').click();
    await page.locator('.ai-paste summary').click();
    await page.locator('#ai-paste-json').fill(JSON.stringify(input));
    await page.locator('[data-apply-json]').click();
  }
  await expect(page.locator(ready)).toBeVisible({timeout:45000});
  return ()=>{expect(errors).toEqual([]);expect(posts).toEqual([]);};
}

async function download(page,id) {
  const started=page.waitForEvent('download');
  await page.locator(panel+' [data-'+id+']').click();
  return readFile(await (await started).path());
}

test('fresh object gets a local finish, editable and reversible with the model request kept offline',async({page})=>{
  const check=await open(page);
  const design=prepareDirect('object',source).design;
  const program=page.locator(panel+' textarea');
  const finish=id=>page.locator('[data-finish="'+id+'"]');
  const active=async id=>{
    await expect(finish(id)).toHaveAttribute('aria-pressed','true',{timeout:30000});
    await expect(program).toHaveValue('finish('+id+')\n'+source.program.join('\n'));
    const json=JSON.parse(await download(page,'json'));
    expect(json).toEqual({...design,finish:id});
    const buffer=await download(page,'object-glb');
    expect(buffer.equals(exportGLB(json).glb)).toBe(true);
  };
  await active('psx');
  await finish('plain').click();
  await active('plain');
  await expect(page.locator('.ai-compare-views')).toBeVisible();
  await page.locator('[data-compare-review]').click();
  await expect(page.locator('.ai-compare-dialog')).toBeVisible();
  await page.locator('[data-close-compare]').click();
  await page.locator('[data-revert-review]').click();
  await expect(finish('psx')).toHaveAttribute('aria-pressed','true');
  await page.setViewportSize({width:390,height:844});
  await finish('worn').click();
  await active('worn');
  await expect(page.locator('.ai-finishes')).toBeVisible();
  expect(await page.locator('.ai-finishes').evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  await page.locator('[data-improve]').click();
  await expect(page.locator('[data-review-data]')).toContainText('wire=rod(stand,tip');
  await expect(page.locator('[data-review-data]')).not.toContainText('data:image');
  await page.locator('[data-cancel-review]').click();
  await page.locator(panel+' [data-edit]').click();
  await expect(page.locator('#os-json')).toHaveValue(/"finish":\s*"worn"/);
  check();
});

test('a buried pair and a loose prop can be restored without sending a vision request',async({page})=>{
  const check=await open(page,'&trial=frog&finish=psx');
  const source=page.locator(panel+' textarea');
  await expect(source).toHaveValue(/eyeL=sphere.*mark\(head,/);
  const prior=await source.inputValue();
  const join=page.locator('.ai-join-panel');
  await page.locator('[data-join]').click();
  await join.locator('[data-hold-prop]').click();
  await expect(join.locator('pre')).toContainText('stalk=rod(hand,center,leaf,base,0.07)');
  await expect(join.locator('[data-join-part=A]')).toHaveValue('hand');
  await expect(join.locator('[data-join-end=B]')).toHaveValue('base');
  await expect(source).toHaveValue(prior);
  await join.locator('[data-apply-join]').click();
  await expect(source).toHaveValue(/stalk=rod\(hand,center,leaf,base,0\.07\)/,{timeout:35000});
  const result=JSON.parse((await download(page,'json')).toString());
  expect(result.finish).toBe('psx');
  expect(result.parts.find(p=>p.name==='stalk').from.to).toBe('hand');
  await page.locator('[data-revert-review]').click();
  await expect(source).toHaveValue(prior);
  check();
});

test('rebuilding an adjusted character in the workshop does not shift its base or lose its finish',async({page})=>{
  const check=await open(page,'&trial=fox&finish=story');
  const program=await page.locator(panel+' textarea').inputValue();
  const original=JSON.parse(await download(page,'json'));
  expect(program).toContain('origin(');
  expect(compileWorkshop(program).parts).toEqual(original.parts);
  const bytes=await download(page,'object-glb');
  await page.locator(panel+' [data-edit]').click();
  await page.locator('#object-studio [data-workshop] summary').click();
  await expect(page.locator('#os-script')).toHaveValue(program);
  await page.locator('#object-studio [data-run]').click();
  await expect(page.locator('#object-studio [data-script-status]')).toContainText('Construido');
  const next=JSON.parse(await page.locator('#os-json').inputValue());
  expect(next.name).toEqual(original.name);
  expect(next.origin).toEqual(original.origin);
  expect(next.finish).toEqual(original.finish);
  expect(exportGLB(next).glb.equals(bytes)).toBe(true);
  check();
});

test('a pasted panel keeps the uncorrected axes available for export and follow-up reviews',async({page})=>{
  const reply={name:'Sintetizador',program:[
    'plate=bevel(2,1.2,.35) | paint(#503949)',
    'line=band(plate,.07,.19) | paint(#22A2A4)',
    'knob1=cylinder(.28,.28,.09) | front(plate,-.42,.25) | rotate(90,0,0)',
    'knob2=cylinder(.28,.28,.09) | front(plate,.42,.25) | rotate(90,0,0)']};
  const check=await open(page,'',panel,reply);
  const program=page.locator(panel+' textarea');
  await expect(program).toHaveValue(/knob1=cylinder\(0\.28,0\.09,0\.28\)/);
  const adjusted=JSON.parse(await download(page,'json'));
  expect(compile(adjusted).layout[2].size).toEqual([.28,.28,.09]);
  await page.locator(panel+' [data-compare]').click();
  await expect(program).toHaveValue('finish(psx)\n'+reply.program.join('\n'));
  const raw=JSON.parse(await download(page,'json'));
  expect(compile(raw).layout[2].size).toEqual([.28,.09,.28]);
  expect((await download(page,'object-glb')).equals(exportGLB(raw).glb)).toBe(true);
  await page.locator('[data-improve]').click();
  await expect(page.locator('[data-review-data]')).toContainText(reply.program[2]);
  await page.locator('[data-cancel-review]').click();
  await page.locator('[data-revert-review]').click();
  expect(JSON.parse(await download(page,'json'))).toEqual(adjusted);
  check();
});

test('a scene recording can change art in place and restore its original camera on mobile',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  const check=await open(page,'&trial=stall','[data-look=cel]');
  const pose=()=>page.evaluate(()=>{
    const c=window.__LOWPOLY64_STATE__.camera;
    return [...c.position.toArray(),...c.quaternion.toArray(),c.fov].map(v=>Math.round(v*1e4));
  });
  const button=id=>page.locator('[data-look='+id+']');
  await expect(button('cel')).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('[data-finish=psx]')).toBeHidden();
  const before=await pose();
  await button('wash').click();
  await expect(button('wash')).toHaveAttribute('aria-pressed','true',{timeout:30000});
  expect(await pose()).toEqual(before);
  await expect(page.locator('.ai-compare-views')).toBeVisible();
  expect(await page.locator('.ai-finishes').evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  await page.locator('[data-revert-review]').click();
  await expect(button('cel')).toHaveAttribute('aria-pressed','true');
  expect(await pose()).toEqual(before);
  check();
});

test('recorded local failures wait for a choice, retain rejected rows and never make an API call',async({page})=>{
  const check=await open(page,'&trial=camper&finish=worn','[data-recover-assembly]');
  const paste=page.locator('#ai-paste-json');
  const original=await paste.inputValue();
  expect(original).toContain('paddle=');
  await expect(page.locator(panel)).toBeHidden();
  await expect(page.locator('[data-recover-assembly]')).toContainText('22 de 26');
  await page.locator('[data-recover-assembly]').click();
  await expect(page.locator(panel)).toBeVisible({timeout:30000});
  await expect(paste).toHaveValue(original);
  const design=JSON.parse((await download(page,'json')).toString());
  expect(design.parts).toHaveLength(22);
  expect(design.finish).toBe('worn');
  await expect(page.locator('.ai-outcome')).toContainText('804 tokens de salida originales');
  expect(compile(design).pieceCount).toBe(31);
  await page.locator('[data-try-art]').click();
  await page.getByRole('button',{name:'Usar sideLug'}).click();
  await expect(page.locator('.ai-progress')).toHaveAttribute('data-state','done',{timeout:30000});
  const camera=JSON.parse((await download(page,'json')).toString());
  expect(camera.parts).toHaveLength(23);
  await expect(page.locator('.ai-outcome')).toContainText('765 tokens de salida originales');
  expect(camera.finish).toBe('psx');
  check();
});

test('one switch preserves the low-poly mesh, mapped pixels, sharp sampling and seams through native save',async({page})=>{
  const check=await open(page);
  const rows=await page.evaluate(async NearestFilter=>{
    const {serializeScene,deserializeScene}=await import('/src/modules/viewport/persistence.js');

    const state=window.__LOWPOLY64_STATE__;
    const snapshot=()=>state.userObjects.children[0].children.map(pivot=>{
      const mesh=pivot.children[0],map=mesh.material.map;
      const canvas=document.createElement('canvas'),c=canvas.getContext('2d');
      const w=canvas.width=map.image.width,h=canvas.height=map.image.height;
      c.drawImage(map.image,0,0);
      const data=c.getImageData(0,0,w,h).data;
      const hash=data=>data.reduce((v,x)=>(Math.imul(v,31)+x)>>>0,0);
      return {id:pivot.name,pixels:hash(data),size:[w,h],uv:hash(new Uint8Array(mesh.geometry.attributes.uv.array.buffer)),
        crisp:map.magFilter===NearestFilter && map.minFilter===NearestFilter,psx:map.userData.psx};
    });
    const before=snapshot();
    await deserializeScene(JSON.parse(JSON.stringify(serializeScene())));
    return {before,after:snapshot()};
  },NearestFilter);
  expect(rows.after).toEqual(rows.before);
  const result=compile({...prepareDirect('object',source).design,finish:'psx'});
  expect(rows.before.length).toBe(result.pieces.length);
  for (const piece of result.pieces) {
    const tex=result.materials.find(t=>t.id===piece.material).texture;
    const mesh=rows.before.find(p=>p.id===piece.id);
    expect(mesh.size).toEqual([tex.width,tex.height]);
    expect(mesh.pixels).toBe(hash(printPixels(tex)));
    expect(mesh.uv).toBe(hash(new Uint8Array(Float32Array.from(piece.mesh.uv.flat()).buffer)));
    if (piece.part!=='badge') expect(mesh.crisp).toBe(true);
  }
  check();
});

test('an optional local finish on a recording survives the saved motion edit without sharing images',async({page})=>{
  const check=await open(page,'&trial=lamp&finish=story');
  const choice=page.locator('[data-finish=story]');
  await expect(choice).toHaveAttribute('aria-pressed','true');
  await page.locator('[data-replay-review]').click();
  await expect(page.locator(panel+' [data-play]')).toBeVisible({timeout:30000});
  await page.locator('[data-finish=psx]').click();
  const next=JSON.parse(await download(page,'json'));
  expect(next.finish).toBe('psx');
  expect(next.motion.followers).toHaveLength(6);
  const node=exportGLB(next);
  expect(node.stats.joints).toBe(7);
  expect((await download(page,'object-glb')).equals(node.glb)).toBe(true);
  check();
});

test('switching from an untouched recording to the fitted face retains finishing, edits and undo',async({page})=>{
  const check=await open(page,'&trial=explorer&finish=story');
  const program=page.locator(panel+' textarea'),button=page.locator(panel+' [data-compare]');
  await expect(program).toHaveValue(/head=portrait/);
  const fitted=await download(page,'object-glb');
  await button.click();
  await expect(program).toHaveValue(/head=bevel/);
  await expect(page.locator('[data-finish=story]')).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('[data-improve]')).toBeVisible();
  expect((await download(page,'object-glb')).equals(fitted)).toBe(false);
  await page.locator('[data-revert-review]').click();
  await expect(program).toHaveValue(/head=portrait/);
  expect((await download(page,'object-glb')).equals(fitted)).toBe(true);
  await button.click();
  await expect(program).toHaveValue(/head=bevel/);
  await page.locator('[data-finish=worn]').click();
  await expect(program).toHaveValue(/^finish\(worn\)\n[^]*head=bevel/);
  await button.click();
  await expect(program).toHaveValue(/^finish\(worn\)\n[^]*head=portrait/);
  const design=JSON.parse(await download(page,'json'));
  expect(compileWorkshop(await program.inputValue()).parts).toEqual(design.parts);
  expect((await download(page,'object-glb')).equals(exportGLB(design).glb)).toBe(true);
  check();
});

test('local graphics remain editable after recoloring, removing and restoring them',async({page})=>{
  const check=await open(page);
  const program=page.locator(panel+' textarea'),toggle=page.locator(panel+' [data-detail]');
  await toggle.click();
  await expect(program).toHaveValue(/print\(vent,back,/);
  await page.locator('[data-finish=worn]').click();
  await expect(program).toHaveValue(/^finish\(worn\)\n[^]*print\(vent,back,/);
  const design=JSON.parse(await download(page,'json'));
  expect(compileWorkshop(await program.inputValue()).parts).toEqual(design.parts);
  await toggle.click();
  await expect(program).not.toHaveValue(/print\(vent,/);
  await expect(page.locator('[data-finish=worn]')).toHaveAttribute('aria-pressed','true');
  await page.locator('[data-revert-review]').click();
  await expect(program).toHaveValue(/print\(vent,back,/);
  await page.locator('[data-improve]').click();
  await expect(page.locator('[data-review-data]')).toContainText('print(vent,back');
  check();
});
