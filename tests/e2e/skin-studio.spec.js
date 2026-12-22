import { expect, test } from '@playwright/test';
import { limitSoftwareRendering } from './helpers/scene-rendering.js';

const open=async page=>{
  await page.addInitScript(()=>localStorage.setItem('lowpoly64-lang','es'));
  await page.goto('/',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__LOWPOLY64_READY__);
};

test('a skeleton in lines becomes a moving character, takes paint and enters the scene',async({page},info)=>{
  test.setTimeout(150000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await open(page);
  await page.locator('#btn-object-studio').click();
  await page.getByRole('button',{name:'Fundir y animar'}).click();
  const panel=page.locator('#skin-studio'),facts=panel.locator('[data-facts]'),file=panel.locator('[data-file]');
  await expect(file).toBeEnabled({timeout:40000});
  await panel.locator('[data-figure] summary').click();
  await panel.getByLabel('Plan de la figura').fill('```json\n'+JSON.stringify({figure:['trunk #1F5563 38x32x26','head #C8552C 34x40x34','legs #274A57 24x11','arms #1F5563 30x9 down hand #C8552C']})+'\n```');
  await panel.getByRole('button',{name:'Construir y animar'}).click();
  await expect(facts).toContainText('11 movimientos',{timeout:40000});
  await expect(file).toBeEnabled();
  await panel.getByRole('button',{name:'Correr'}).click();
  await expect(panel.getByRole('button',{name:'Correr'})).toHaveAttribute('aria-pressed','true');
  await panel.locator('[data-paint] summary').click();
  const pending=page.waitForEvent('download');
  await panel.locator('[data-sheet=front]').click();
  const guide=info.outputPath('front.png');
  await (await pending).saveAs(guide);
  const plain=await facts.textContent();
  await panel.locator('[data-painted=front]').setInputFiles(guide);
  await expect(panel.getByRole('button',{name:'Quitar pintura'})).toBeEnabled({timeout:40000});
  expect(plain).toContain('10 huesos');
  await expect(file).toBeEnabled({timeout:40000});
  await panel.getByRole('button',{name:'Añadir a la escena'}).click();
  await expect(panel).toHaveCount(0);
  await expect(page.locator('#object-studio')).toHaveCount(0);
  const clips=await page.evaluate(()=>window.__LOWPOLY64_STATE__.userObjects.children.map(g=>g.userData.animations.map(a=>a.name).sort()));
  expect(clips).toEqual([['attack','cheer','fall','idle','jump','run','talk','walk','wave']]);
  expect(errors).toEqual([]);
});

test('a broken plan keeps the last model and says which line fails',async({page})=>{
  test.setTimeout(90000);
  await open(page);
  await page.evaluate(async()=>(await import('/src/modules/objects/skin-panel.js')).openSkinPanel());
  const panel=page.locator('#skin-studio');
  await panel.getByLabel('Plan de la figura').fill('trunk #1F5563 38x32x26\n+ orb #ffffff ball @nowhere 4,4,4');
  await panel.getByRole('button',{name:'Construir y animar'}).click();
  await expect(panel.locator('[data-status]')).toContainText('@nowhere',{timeout:40000});
  await expect(panel.locator('[data-file]')).toBeDisabled();
  await panel.getByLabel('Plan de la figura').fill('trunk #1F5563 38x32x26\nlegs #274A57 24x11');
  await panel.getByRole('button',{name:'Construir y animar'}).click();
  await expect(panel.locator('[data-file]')).toBeEnabled({timeout:40000});
  await panel.getByLabel('Plan de la figura').fill('legs #274A57 24x11');
  await panel.getByRole('button',{name:'Construir y animar'}).click();
  await expect(panel.locator('[data-status]')).toContainText('trunk',{timeout:40000});
  await expect(panel.locator('[data-file]')).toBeEnabled();
});

test('moving a table built by the model carries its objects, and the scene can be played',async({page})=>{
  test.setTimeout(180000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/assistant/scene',route=>{errors.push('Unexpected model request');return route.abort();});
  await limitSoftwareRendering(page);
  await page.goto('/?studio=ai&demo=flash-alfarera',{waitUntil:'domcontentloaded'});
  const panel=page.locator('.ai-plan'),shift=panel.locator('.ai-shift'),source=panel.getByLabel('Plano en JSON');
  await expect(panel.getByRole('button',{name:'Probar giro'})).toBeVisible({timeout:95000});
  const before=JSON.parse(await source.inputValue()),table=before.items.findIndex(o=>o.label==='mesa'),bowl=before.items.findIndex(o=>o.label==='palangana');
  await panel.locator('[name=part]').selectOption('items-'+table);
  await shift.getByLabel('X (m)').fill('0.5');
  await shift.getByRole('button',{name:'Mover en la escena'}).click();
  await expect(panel.locator(':scope > [role=status]')).toContainText('se han movido 5 más',{timeout:75000});
  const after=JSON.parse(await source.inputValue());
  expect(after.items[bowl].x).toBeCloseTo(before.items[bowl].x+.5,3);
  const {html,stats}=await page.evaluate(async()=>(await import('/src/modules/playable/open.js')).buildPlayable());
  expect(stats.views).toBeGreaterThan(1);
  expect(stats.area).toBeGreaterThan(8);
  const game=await page.context().newPage();
  game.on('pageerror',e=>errors.push(e.message));
  game.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url());});
  await game.addInitScript(()=>{window.playableStill=true;});
  await game.setContent(html);
  await game.waitForFunction(()=>window.playable);
  const walk=await game.evaluate(()=>{const at=()=>[playable.me.x,playable.me.z],a=at();const all=['l','r','u','d'].map(k=>{playable.advance(1.5,[k]);return at();});return Math.max(...all.map(b=>Math.hypot(b[0]-a[0],b[1]-a[1])));});
  expect(walk).toBeGreaterThan(.5);
  // Whoever stands next to a neighbour can read all that they have to say.
  expect(stats.neighbours).toBeGreaterThan(0);
  const chat=await game.evaluate(()=>{
    const [n]=playable.cast,spot=[...Array(16).keys()].map(i=>i*Math.PI/8).map(a=>[n.me.x+Math.sin(a),n.me.z+Math.cos(a)]).find(([x,z])=>playable.free(x,z));
    playable.stand(...spot);playable.advance(.2);const near=playable.near,lines=[];
    playable.act('talk');
    for(let i=0;i<20&&playable.talking;i++){playable.advance(6);lines.push([playable.talking,document.querySelector('#talk span').textContent]);playable.act('talk');}
    return {near,lines,hidden:document.querySelector('#talk').hidden};
  });
  expect(chat.near).toBeTruthy();
  expect(chat.lines.length).toBeGreaterThan(0);
  for(const [said,shown] of chat.lines)expect(shown).toBe(said);
  expect(chat.hidden).toBe(true);
  expect(errors).toEqual([]);
});
