import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { limitSoftwareRendering } from './helpers/scene-rendering.js';
import { spanish } from './helpers/spanish.js';

test.use(spanish);

const wall={camera:[0,1.45,7,0,1.4,0],fov:48,snap:false,watch:['orb','@0'],items:[{kind:'sphere',x:1,y:1.55,z:0,size:[1.24,1.24,1.24],label:'orb'},{kind:'box',x:.59,z:2.9,y:1.47,size:[1.25,2.7,.35]}],actors:[{x:-1,z:.9}]};

test('a scene review proposes a reversible camera in a worker and never calls a model',async({page})=>{
  test.setTimeout(390000);
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  await page.route('**/assistant/scene',route=>{errors.push('Unexpected model request');return route.abort();});
  await limitSoftwareRendering(page);
  await page.goto('/?studio=ai&demo=flash-azotea',{waitUntil:'domcontentloaded'});
  const panel=page.locator('.ai-plan'),review=panel.locator('.ai-watch');
  const source=panel.getByLabel('Plano en JSON');
  const run=review.locator('[data-measure]'),compare=review.locator('[data-compare]');
  const report=review.locator('.ai-watch-results');
  const read=async()=>JSON.parse(await source.inputValue());
  await expect(review).toBeVisible({timeout:135000});
  await review.locator('summary').click();
  await expect(review.locator('option')).not.toHaveCount(0);
  await panel.locator('.ai-source summary').click();
  await source.fill(JSON.stringify(wall));
  await expect(review.locator('.ai-watch-list')).toContainText('orb');
  await run.click();
  await expect(run).toBeEnabled({timeout:145000});
  await expect(report.locator('section')).toHaveCount(2);
  await expect(report.locator('section').first()).toContainText('0 % →');
  await expect(report.locator('section').first()).toContainText('Delante');
  expect(await read()).toEqual(wall);
  await compare.click();
  await expect(compare).toHaveText('Volver a la cámara original',{timeout:45000});
  const proposed=await read();
  expect(proposed.camera).not.toEqual(wall.camera);
  expect(proposed.items).toEqual(wall.items);
  expect(proposed.actors).toEqual(wall.actors);
  expect(proposed.watch).toEqual(wall.watch);
  await compare.click();
  await expect(compare).toHaveText('Usar cámara propuesta',{timeout:45000});
  expect(await read()).toEqual(wall);
  await source.fill('{');
  await expect(compare).toBeHidden();
  await expect(report).toBeEmpty();
  await source.fill(JSON.stringify(wall));
  await page.route('**/watch-worker.js*',async route=>{
    await page.waitForTimeout(3000).catch(()=>{});
    await route.continue().catch(()=>{});
  });
  await run.click();
  await review.locator('[data-stop-review]').click();
  await expect(run).toBeEnabled();
  await expect(report).toContainText('Búsqueda detenida');
  await run.click();
  await source.fill(JSON.stringify({...wall,fov:39}));
  await expect(run).toBeEnabled();
  await expect(report).toBeEmpty();
  await expect(compare).toBeHidden();
  expect((await read()).fov).toBe(39);
  expect(errors).toEqual([]);
});

test('the Lisbon and Atocha sessions open locally with their recorded usage and a measurable selection',async({page})=>{
  test.setTimeout(630000);
  const plans=JSON.parse(readFileSync(new URL('../../src/data/psx/flash-views.json',import.meta.url)));
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  await page.route('**/assistant/scene',route=>{errors.push('Unexpected model request');return route.abort();});
  await limitSoftwareRendering(page);
  for(const key of ['flash-lisboa-1','flash-lisboa','flash-atocha']){
    const entry=plans[key];
    await page.goto('/?studio=ai&demo='+key,{waitUntil:'domcontentloaded'});
    const review=page.locator('.ai-watch');
    await expect(review).toBeVisible({timeout:135000});
    await expect(page.locator('.ai-current')).toContainText('Reproducción local');
    await expect(page.locator('.ai-usage summary')).toContainText(entry.usage.total.toLocaleString('es-ES'));
    await expect(page.locator('.ai-outcome')).toContainText(entry.prompt);
    await review.locator('summary').click();
    await expect(review.locator('.ai-watch-list')).toContainText(key==='flash-atocha'?/colibri.*flor.*botanica/i:/ballena.*revisora/i);
    await review.locator('[data-measure]').click();
    await expect(review.locator('[data-measure]')).toBeEnabled({timeout:145000});
    await expect(review.locator('.ai-watch-results section')).toHaveCount(key==='flash-atocha'?3:2);
    if(key==='flash-lisboa-1'){
      await expect(review.locator('.ai-watch-results')).toContainText(/Banco/i);
      await expect(review.locator('[data-compare]')).toBeVisible();
    }
    const source=page.getByLabel('Plano en JSON');
    expect(JSON.parse(await source.inputValue())).toEqual(entry.plan.args);
    if(key==='flash-atocha'){
      const fits=page.locator('.ai-fits');
      await fits.locator('summary').click();
      await expect(fits).toContainText('Paneles · colibri');
      await expect(fits).toContainText('10,1 cm y 11,8 cm');
      const [download]=await Promise.all([page.waitForEvent('download'),fits.locator('[data-save]').click()]);
      const saved=JSON.parse(readFileSync(await download.path()));
      expect(saved.args.actors).toEqual(entry.plan.args.actors);
      expect(saved.args.camera).toEqual(entry.plan.args.camera);
      const changed=saved.args.items.filter((row,i)=>JSON.stringify(row)!==JSON.stringify(entry.plan.args.items[i]));
      expect(changed.map(o=>o.kind)).toEqual(['extrude','extrude']);
      const camera=()=>page.evaluate(()=>window.__LOWPOLY64_STATE__.camera.position.toArray());
      await fits.getByRole('button',{name:'Ver Paneles · colibri'}).click();
      const close=await camera();
      expect(close).not.toEqual(saved.args.camera.slice(0,3));
      const off=fits.getByRole('button',{name:'Ver sin ajustes'});
      const on=fits.getByRole('button',{name:'Ver con ajustes'});
      await off.click();
      await expect(on).toBeVisible({timeout:135000});
      (await camera()).forEach((value,i)=>expect(value).toBeCloseTo(close[i],12));
      expect(JSON.parse(await source.inputValue())).toEqual({...entry.plan.args,snap:false});
      await on.click();
      await expect(off).toBeVisible({timeout:135000});
      (await camera()).forEach((value,i)=>expect(value).toBeCloseTo(close[i],12));
      expect(JSON.parse(await source.inputValue())).toEqual(entry.plan.args);
    }
  }
  expect(errors).toEqual([]);
});
