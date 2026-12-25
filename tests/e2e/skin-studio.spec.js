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
  expect(plain).toContain('15 huesos');
  await expect(file).toBeEnabled({timeout:40000});
  await panel.getByRole('button',{name:'Añadir a la escena'}).click();
  await expect(panel).toHaveCount(0);
  await expect(page.locator('#object-studio')).toHaveCount(0);
  const clips=await page.evaluate(()=>window.__LOWPOLY64_STATE__.userObjects.children.map(g=>g.userData.animations.map(a=>a.name).sort()));
  expect(clips).toEqual([['attack','cheer','dance','fall','hit','idle','jump','run','talk','walk','wave']]);
  expect(errors).toEqual([]);
});

test('a faulty plan is mended and explained, and an unusable one keeps the last model',async({page})=>{
  test.setTimeout(90000);
  await open(page);
  await page.evaluate(async()=>(await import('/src/modules/objects/skin-panel.js')).openSkinPanel());
  const panel=page.locator('#skin-studio');
  await panel.getByLabel('Plan de la figura').fill('trunk #1F5563 38x32x26\n+ orb #ffffff ball @nowhere 4,4,4');
  await panel.getByRole('button',{name:'Construir y animar'}).click();
  await expect(panel.locator('[data-status]')).toContainText('Arreglado al leer',{timeout:40000});
  await expect(panel.locator('[data-status]')).toContainText('@nowhere');
  await expect(panel.locator('[data-file]')).toBeEnabled();
  await panel.getByLabel('Plan de la figura').fill('Lo siento, no puedo ayudarte con eso.');
  await panel.getByRole('button',{name:'Construir y animar'}).click();
  await expect(panel.locator('[data-status]')).toContainText('No hay ninguna línea',{timeout:40000});
  await expect(panel.locator('[data-file]')).toBeEnabled();
});

test('the local model turns one sentence into a moving character',async({page})=>{
  test.setTimeout(120000);
  await open(page);
  const ticket='b'.repeat(64),profile={model:'muse-glimmer-1.5',reasoning:'low',maxTokens:16384,endpoint:'http://192.168.3.8:8080/v1/chat/completions',hasKey:true,ticket},seen=[];
  let reply={error:'network'};
  await page.route('**/__retrovisor_device/**',route=>{seen.push([route.request().headers()['x-retrovisor-device'],route.request().postDataJSON()]);return route.fulfill({json:reply});});
  await page.evaluate(async content=>{const meta=document.createElement('meta');meta.name='retrovisor-device';meta.content=content;document.head.append(meta);(await import('/src/modules/objects/skin-panel.js')).openSkinPanel();},Buffer.from(JSON.stringify(profile)).toString('base64'));
  const panel=page.locator('#skin-studio'),create=panel.locator('[data-create]'),status=panel.locator('[data-status]');
  await expect(panel.locator('[data-link]')).toContainText('Modelo: muse-glimmer-1.5');
  await expect(create).toBeDisabled();
  await panel.getByLabel('Descríbelo en una frase').fill('un tigre karateka');
  await create.evaluate(button=>button.click());
  expect(seen).toEqual([]);
  await create.click();
  await expect(status).toContainText('Comprueba que esté encendido');
  reply={value:{figure:['name Kaito','trunk #F2EBDC 48x38x26','head #E67E22:fur 36x38x34','legs #F2EBDC 30x12','arms #F2EBDC 34x10 forward hand #E67E22','marks #1A1A1A stripes','say ¡Kiai!']}};
  await panel.getByLabel('Descríbelo en una frase').press('Enter');
  await expect(panel.locator('[data-facts]')).toContainText('11 movimientos',{timeout:40000});
  await expect(panel.getByLabel('Plan de la figura')).toHaveValue(/^name Kaito\ntrunk/);
  expect(seen.map(([t])=>t)).toEqual([ticket,ticket]);
  expect(Object.keys(seen[1][1]).sort()).toEqual(['brief','instructions','maxTokens','model','reasoning']);
  expect(seen[1][1].brief).toBe('Write name and say in Spanish: un tigre karateka');
});

test('moving a table built by the model carries its objects, and the scene can be played',async({page})=>{
  test.setTimeout(180000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/assistant/scene',route=>{errors.push('Unexpected model request');return route.abort();});
  await limitSoftwareRendering(page);
  await page.goto('/es/?studio=ai&demo=flash-alfarera',{waitUntil:'domcontentloaded'});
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
  // On screen, right goes right and left goes left.
  const side=await game.evaluate(()=>{
    const {me}=playable,[x,z,yaw]=[me.x,me.z,me.yaw];
    return ['l','r'].map(k=>{
      playable.stand(x,z,yaw);playable.advance(.1);
      const {view}=DATA.cameras[playable.view],across=()=>view[0]*me.x+view[8]*me.z,from=across();
      playable.advance(.6,[k]);return across()-from;
    });
  });
  expect(side[0]).toBeLessThanOrEqual(0);
  expect(side[1]).toBeGreaterThanOrEqual(0);
  expect(side[1]-side[0]).toBeGreaterThan(.2);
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

test('a rigid object explains in English why it cannot be fused',async({page})=>{
  await limitSoftwareRendering(page);
  await page.goto('/en/',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__LOWPOLY64_READY__);
  await page.locator('#btn-object-studio').click();
  await page.locator('#os-json').fill(JSON.stringify({name:'Crate',palette:{body:'#8a5a30'},parts:[{name:'crate',shape:'box',color:'body',size:[2,2,2],at:[0,1,0]}]}));
  await page.locator('#object-studio [data-preview]').click();
  await expect(page.locator('#object-studio [data-glb]')).toBeEnabled({timeout:20000});
  await page.locator('[data-skin]').click();
  await expect(page.locator('#skin-studio [data-status]')).toContainText('This object is rigid',{timeout:40000});
});
