import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { limitSoftwareRendering } from './helpers/scene-rendering.js';
import { spanish } from './helpers/spanish.js';

test.use(spanish);

const worlds=JSON.parse(readFileSync(new URL('../../src/data/psx/flash-worlds.json',import.meta.url)));
for(const [id,entry] of Object.entries(worlds)){
  test(id+' opens a real Flash plan, preserves it and relights it without a model',async({page})=>{
    test.setTimeout(300000);
    const errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    await page.route('**/assistant/scene',route=>{errors.push('Unexpected model request');return route.abort();});
    await limitSoftwareRendering(page);
    await page.goto('/?studio=ai&demo='+id,{waitUntil:'domcontentloaded'});
    const panel=page.locator('.ai-plan'),ambience=panel.locator('.ai-atmos');
    const source=panel.getByLabel('Plano en JSON');
    const json=async()=>JSON.parse(await source.inputValue());
    const live=()=>page.evaluate(()=>window.__LOWPOLY64_STATE__.stage.lighting?.world);
    await expect(ambience).toBeVisible({timeout:135000});
    await expect(page.locator('.ai-current')).toContainText('Reproducción local');
    await expect(page.locator('.ai-usage summary')).toContainText('Sesión original');
    await expect(page.locator('.ai-usage summary')).toContainText(entry.usage.total.toLocaleString('es-ES'));
    await expect(page.locator('.ai-outcome')).toContainText(entry.prompt);
    expect(await json()).toEqual(entry.plan.args);
    expect(await live()).toMatchObject(entry.plan.args.world);
    await ambience.locator('summary').click();
    if(id==='flash-puerto'||id==='flash-plaza'){
      await ambience.locator('[name=world-art]').selectOption('cel');
      await ambience.locator('[name=mood]').selectOption('polar');
      expect((await json()).world).toMatchObject({palette:'jade',art:'cel',horizon:'peaks',weather:'aurora'});
      expect((await json()).light).toBe('night');
      await expect(panel.locator('[name=light]')).toHaveValue('night');
      await ambience.locator('[data-revert]').click();
      expect(await json()).toEqual(entry.plan.args);
    }
    const next=entry.plan.args.world.palette==='jade'?'copper':'jade';
    await ambience.locator('[data-palette="'+next+'"]').click();
    await ambience.locator('[name=world-weather]').selectOption('aurora');
    await ambience.locator('[name=world-horizon]').selectOption('spires');
    const changed=await json();
    expect(changed.world).toMatchObject({palette:next,weather:'aurora',horizon:'spires'});
    expect({...changed,world:entry.plan.args.world}).toEqual(entry.plan.args);
    await ambience.locator('[data-plain]').click();
    expect((await json()).world).toBeUndefined();
    await ambience.locator('[data-revert]').click();
    expect(await json()).toEqual(entry.plan.args);
    await ambience.locator('[data-palette="'+next+'"]').click();
    const art=id==='flash-lavanderia'?'noir':id==='flash-cielo'?'wash':'';
    if(art){
      await ambience.locator('[name=world-art]').selectOption(art);
      expect((await json()).world.art).toBe(art);
      expect((await json()).actors).toEqual(entry.plan.args.actors);
    }
    if(id==='flash-plaza'){
      await ambience.locator('[name=world-art]').selectOption('ink');
      await panel.locator('[name=view]').selectOption('chest');
      const clothing=panel.locator('.ai-wardrobe');
      await clothing.locator(':scope > summary').click();
      await clothing.getByText('Combinar rostros',{exact:true}).click();
      await clothing.locator('[name=faceArt]').selectOption('cel');
      expect((await json()).actors[0].faceArt).toBe('cel');
      expect((await json()).actors[1]).toEqual(entry.plan.args.actors[1]);
    }
    if(id==='flash-puerto'){
      const reflect=ambience.locator('[name=reflect]');
      await expect(reflect).toBeChecked();
      await reflect.uncheck();
      expect((await json()).world.reflect).toBe(false);
      await reflect.check();
      expect((await json()).world.reflect).toBeUndefined();
      await ambience.locator('[name=world-orbit]').selectOption('rings');
      expect((await json()).world.orbit).toBe('rings');
      const index=entry.plan.args.items.findIndex(o=>o.of==='ballena'&&!o.def);
      await panel.locator('[name=hero]').selectOption(String(index));
      expect((await json()).hero).toBe(index);
    }
    if(id==='flash-azotea'){
      const index=entry.plan.args.items.findIndex(o=>o.label==='dragonFace'&&!o.def);
      const option=panel.locator('[name=view] option[value=detail]');
      await expect(option).toHaveJSProperty('disabled',true);
      await panel.locator('[name=hero]').selectOption(String(index));
      await expect(option).toHaveJSProperty('disabled',false);
      await panel.locator('[name=view]').selectOption('detail');
      expect((await json()).hero).toBe(index);
    }
    await panel.getByRole('button',{name:'Aplicar en local',exact:true}).click();
    const message=panel.locator(':scope > [role=status]');
    await expect(message).toContainText('Aplicado sin llamar a Flash.',{timeout:100000});
    if(id==='flash-puerto'){
      await expect(message).toContainText('Cámaras evaluadas');
      expect((await live()).orbit).toBe('rings');
    }
    if(id==='flash-azotea'){
      await expect(message).toContainText('Cámaras evaluadas');
      const check=await page.evaluate(()=>{
        const s=window.__LOWPOLY64_STATE__;
        return {position:s.camera.position.toArray(),items:s.userObjects.children.length};
      });
      expect(check.position[1]).toBeGreaterThan(24);
      expect(check.position[2]).toBeLessThan(-17);
      expect(check.items).toBeGreaterThan(17);
      expect((await json()).camera).toEqual(entry.plan.args.camera);
      await panel.locator('[name=hero]').selectOption('');
      await expect(panel.locator('[name=view]')).toHaveValue('');
      expect((await json()).hero).toBeUndefined();
    }
    expect((await live()).palette).toBe(next);
    if(art)expect((await live()).art).toBe(art);
    if(id==='flash-plaza'){
      expect((await live()).art).toBe('ink');
      const cast=await page.evaluate(()=>{
        const s=window.__LOWPOLY64_STATE__;
        const g=s.userObjects.children.find(c=>c.userData.retroActorRow===0);
        const names=g.children.map(o=>o.name);
        return {position:s.camera.position.toArray(),wheels:names.filter(n=>n.startsWith('Rueda_')).length,
          stick:names.some(n=>n.startsWith('Pala_')),head:g.getObjectByName('Cabeza').scale.x};
      });
      expect(cast.wheels).toBe(8);expect(cast.stick).toBeFalsy();expect(cast.head).toBeCloseTo(1.16);
      expect(cast.position).not.toEqual(entry.plan.args.camera.slice(0,3));
      const draft=await json();
      expect(draft.camera).toEqual(entry.plan.args.camera);
      expect(draft.actors[0].faceArt).toBe('cel');
    }
    await expect(page.locator('.ai-usage')).toBeHidden();
    expect(errors).toEqual([]);
  });
}

test('world prompts select the set tool and remain editable until submitted',async({page})=>{
  test.setTimeout(180000);
  const calls=[];
  await page.route('**/assistant/scene',route=>{calls.push(route.request().url());return route.abort();});
  await limitSoftwareRendering(page);
  await page.goto('/?studio=ai',{waitUntil:'domcontentloaded'});
  for(const [name,era] of [['Fantasía PS1','PS1'],['Barrio PS2','PS2'],['Anime PS1','PS1'],['Tinta PS2','PS2']]){
    await page.locator('.ai-examples').getByRole('button',{name}).click({timeout:95000});
    await expect(page.locator('#ai-mode')).toHaveValue('set');
    await expect(page.locator('#ai-brief')).toHaveValue(new RegExp(era));
  }
  await page.locator('[data-scene-demos] summary').click();
  for(const id of Object.keys(worlds))
    await expect(page.locator('[data-scene-demos] a[href*="demo='+id+'"]')).toBeVisible();
  expect(calls).toEqual([]);
});

test('a link to a local variation can always return to the original atmosphere',async({page})=>{
  test.setTimeout(220000);
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  page.on('console',m=>{if(/Shader Error|WebGL: INVALID|Framebuffer is incomplete/.test(m.text()))errors.push(m.text());});
  await page.route('**/assistant/scene',route=>{errors.push('Unexpected model request');return route.abort();});
  await limitSoftwareRendering(page);
  await page.goto('/?studio=ai&demo=flash-puerto&art=wash&mood=hills&hero=ballena',{waitUntil:'domcontentloaded'});
  const panel=page.locator('.ai-plan'),ambience=panel.locator('.ai-atmos');
  await expect(ambience).toBeVisible({timeout:135000});
  await expect(page.locator('.ai-current')).toContainText('Variante local');
  await expect(page.locator('.ai-usage summary')).toContainText('Sesión original');
  const json=async()=>JSON.parse(await panel.getByLabel('Plano en JSON').inputValue());
  const initial=worlds['flash-puerto'].plan.args;
  const draft=await json();
  expect(draft.world).toMatchObject({art:'wash',horizon:'terraces',weather:'petals'});
  expect(draft.items).toEqual(initial.items);
  expect(draft.hero).toBe('ballena');
  const textures=panel.locator('.ai-texture');
  await textures.locator('summary').click();
  const picker=textures.getByLabel('Textura del modelo');
  const option=picker.locator('option').filter({hasText:'Cielo 360°'});
  await picker.selectOption(await option.getAttribute('value'));
  await expect(textures.locator('a')).toHaveAttribute('download','retrovisor-cielo-360.png');
  expect(await textures.evaluate(el=>{
    const canvas=el.querySelector('canvas'),source=window.__LOWPOLY64_STATE__.scene.background.image;
    const href=el.querySelector('a').href;
    return canvas.width===2048&&canvas.height===1024&&href.startsWith('data:image/png')&&href===source.toDataURL('image/png');
  })).toBe(true);
  await textures.locator('summary').click();
  await ambience.locator('summary').click();
  await expect(ambience.locator('[name=mood]')).toHaveValue('hills');
  await ambience.locator('[data-revert]').click();
  expect(await json()).toEqual({...initial,hero:'ballena'});
  await ambience.locator('[name=reflect]').uncheck();
  await ambience.locator('[name=mood]').selectOption('layers');
  expect((await json()).world.reflect).toBe(false);
  await panel.getByRole('button',{name:'Aplicar en local',exact:true}).click();
  await expect(panel.locator(':scope > [role=status]')).toContainText('Aplicado sin llamar a Flash.',{timeout:100000});
  expect(await page.evaluate(()=>{
    const s=window.__LOWPOLY64_STATE__;
    return [s.stage.lighting.world.horizon,!!s.stage.rig.getObjectByName('Reflejo del entorno')];
  })).toEqual(['decks',false]);
  expect(errors).toEqual([]);
});
