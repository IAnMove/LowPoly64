import { test, expect } from '@playwright/test';
import { limitSoftwareRendering } from './helpers/scene-rendering.js';
import { spanish } from './helpers/spanish.js';

test.use(spanish);

test('a Flash identity has separate face and fabric maps; local UV changes can be undone',async({page})=>{
  test.setTimeout(180000);
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('request',req=>{if(req.url().endsWith('/assistant/scene'))errors.push('Unexpected model request');});
  await limitSoftwareRendering(page);
  await page.goto('/?studio=ai&demo=flash-dj',{waitUntil:'domcontentloaded'});
  const panel=page.locator('.ai-plan');
  await expect(panel).toBeVisible({timeout:90000});
  await panel.locator('.ai-texture > summary').click();
  const maps=panel.locator('.ai-texture select');
  await expect(maps.locator('option').nth(0)).toContainText('Cara');
  await expect(maps.locator('option').nth(1)).toContainText('Camiseta');
  const download=panel.locator('.ai-texture a');
  const original=await download.getAttribute('href');
  expect(original.startsWith('data:image/png;base64,')).toBe(true);
  await maps.selectOption('1');
  expect(await download.getAttribute('href')).not.toBe(original);
  await maps.selectOption('0');
  await panel.locator('.ai-wardrobe summary').filter({hasText:'Combinar rostros'}).click();
  await panel.locator('[name=eyes]').selectOption('freckles');
  await panel.locator('[name=mouth]').selectOption('gentle');
  await panel.getByRole('button',{name:'Aplicar en local'}).click();
  await expect(panel.locator('[role=status]')).toContainText('Aplicado',{timeout:30000});
  expect(await download.getAttribute('href')).not.toBe(original);
  await page.locator('#scene-undo').click();
  await expect.poll(async()=>await download.getAttribute('href')===original,{timeout:20000}).toBe(true);
  expect(errors).toEqual([]);
});

test('named solids are built once per instance and carried through native JSON saves',async({page})=>{
  test.setTimeout(180000);
  await limitSoftwareRendering(page);
  await page.goto('/?studio=ai&demo=flash-faroles',{waitUntil:'domcontentloaded'});
  const panel=page.locator('.ai-plan');
  await expect(panel).toBeVisible({timeout:90000});
  await panel.locator('[name=part]').selectOption('actors-0');
  await panel.getByRole('button',{name:'Aplicar en local'}).click();
  await expect(panel.locator('[role=status]')).toContainText('Aplicado',{timeout:30000});
  const result=await page.evaluate(async()=>{
    const root=window.__LOWPOLY64_STATE__.userObjects;
    const {serializeScene,deserializeScene}=await import('/src/modules/viewport/persistence.js');
    function inspect(){
      let parts=0,maps=0,lantern=0;
      root.traverse(node=>{
        if(node.userData?.name==='lantern')lantern=node.children.length;
        if(!node.isMesh)return;
        parts++;
        if(node.material.map)maps++;
      });
      return {parts,maps,lantern,objects:root.children.length};
    }
    const before=inspect();
    await deserializeScene(JSON.parse(JSON.stringify(serializeScene())));
    return {before,after:inspect()};
  });
  expect(result.before.objects).toBe(1);
  expect(result.before.lantern).toBe(6);
  expect(result.after).toEqual(result.before);
});
