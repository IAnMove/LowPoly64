import { test, expect } from '@playwright/test';
import { randomBytes } from 'node:crypto';
import { createCompanionServer } from '../../server/agent/companion.js';
import { callSceneTool } from '../../server/agent/scene-profile.js';
import { limitSoftwareRendering } from './helpers/scene-rendering.js';
import { pairPage } from './helpers/companion.js';

test.describe.configure({ timeout: 240_000 });
test('an isolated scene agent reviews rendered subjects, fixes them once and restores everything in one undo', async ({page, baseURL}) => {
  const origin = new URL(baseURL).origin;
  const companion = createCompanionServer({
    port: 0, token: randomBytes(32).toString('hex'), allowedOrigins: [origin],
    commandTimeoutMs: 65000, heartbeatTimeoutMs: 90000,
  });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', e => { if (e.type() === 'error') errors.push(e.text().slice(0,200)); });
  const { port } = await companion.listen();
  try {
    await limitSoftwareRendering(page);
    const config = await page.request.get('http://127.0.0.1:' + port + '/agent/config', { headers: { origin, authorization: 'Bearer ' + companion.config.token } });
    await pairPage(page, companion.config.token);
    await page.route('**/agent/config', route => route.fulfill({ response:config }));
    await page.goto('/', {waitUntil:'domcontentloaded',timeout:120000});
    await page.waitForFunction(()=>window.__LOWPOLY64_READY__,null,{timeout:90000});
    await expect.poll(()=>companion.registry.sessions.size,{timeout:30000}).toBe(1);
    const command = async (name, args = {}) => {
      const result = await callSceneTool(companion.registry.routeCommand.bind(companion.registry),name,args);
      expect(result.ok, JSON.stringify(result.error)).toBe(true);
      return result.data;
    };
    await command('set_camera',{position:[3,3,7],target:[0,1,0],fov:48});
    await command('set_lighting',{ambient_intensity:0,sun_intensity:0,contact:0.6});
    await command('add_terrain',{name:'Floor',size:[16,16],style:'plain',color:'#556633'});
    const placed = await command('place_parts',{name:'Floating crate',parts:[
      { shape:'box',size:[2,2,2],at:[0,1.22,0],color:'#ddddbb' },
    ]});
    const before = await command('get_scene_summary');
    const review = await command('review_scene');
    expect(review.checked).toBe(1);
    expect(review.visible).toBe(1);
    expect(review.exposure.darkPercent).toBeGreaterThan(95);
    expect(review.fixable).toBe(2);
    expect(review.issues).toContainEqual(expect.objectContaining({id:placed.id,code:'floating',deltaY:-0.22}));
    expect((await command('get_scene_summary')).history).toEqual(before.history);
    const after = await command('polish_scene');
    expect(after.changes).toEqual({grounded:[placed.id],fill:true,framed:false});
    expect(after.exposure.mean).toBeGreaterThan(25);
    expect(after.fixable).toBe(0);
    expect((await command('polish_scene')).changes.grounded).toEqual([]);
    expect((await command('get_scene_summary')).history.undoDepth).toBe(before.history.undoDepth+1);
    expect((await command('get_object',{id:placed.id})).bounds.min[1]).toBeCloseTo(0,4);
    await command('undo');
    expect((await command('get_scene_summary')).lighting).toEqual(before.lighting);
    expect((await command('get_object',{id:placed.id})).bounds.min[1]).toBeCloseTo(0.22,4);
    await command('redo');
    expect((await command('review_scene')).fixable).toBe(0);
    await command('set_camera',{position:[14,3,7],target:[14,1,0],fov:42});
    expect((await command('review_scene')).visible).toBe(0);
    const shot = await command('polish_scene',{ids:[placed.id],frame:true,ground:false});
    expect(shot.visible).toBe(1);
    expect(shot.changes.framed).toBe(true);
    await command('undo');
    expect((await command('review_scene')).visible).toBe(0);
    expect(errors).toEqual([]);
  } finally { await page.close(); await companion.close(); }
});

test('lighting, filters and focus mode work on the editable Flash scene', async ({page})=>{
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto('/?demo=campamento',{waitUntil:'domcontentloaded',timeout:120000});
  await page.waitForFunction(()=>window.__LOWPOLY64_STATE__?.userObjects.children.length===16,null,{timeout:90000});
  const viewport=page.locator('#viewport');
  const width=async()=> (await viewport.boundingBox()).width;
  const initial=await width();
  await page.locator('#scene-focus').click();
  expect(await width()).toBeGreaterThan(initial+400);
  await page.keyboard.press('Escape');
  expect(await width()).toBe(initial);
  const look = page.locator('[data-look=night]');
  await look.click();
  await expect(look).toHaveAttribute('aria-pressed','true');
  await page.locator('#scene-art summary').click();
  await page.locator('#scene-finish').selectOption('cartridge');
  const saved = await page.evaluate(async () => {
    const {serializeScene,deserializeScene} = await import('/src/modules/viewport/persistence.js');
    const json=serializeScene();
    await deserializeScene(json);
    return { lighting:serializeScene().lighting, count:window.__LOWPOLY64_STATE__.scene.getObjectByName('Retrovisor_ContactShadows')?.count };
  });
  expect(saved.lighting.points).toHaveLength(2);
  expect(saved.lighting.finish).toBe('cartridge');
  expect(saved.lighting.contact).toBe(0.8);
  expect(saved.count).toBeGreaterThan(5);
  await page.locator('#scene-review').click();
  await expect(page.locator('#scene-report')).toContainText('/15',{timeout:45000});
  const search = page.locator('#template-search');
  await search.fill('chair');
  await expect(page.locator('[data-template-id=chair]')).toBeVisible();
  await search.fill('xyz_no_result');
  await expect(page.locator('#template-empty')).toBeVisible();
  await search.clear();
  await expect(page.locator('#template-empty')).toBeHidden();
  await page.setViewportSize({width:720,height:700});
  await expect(page.locator('#left-panel')).toBeHidden();
  await expect(page.locator('#right-panel')).toBeHidden();
  expect(await width()).toBeGreaterThan(650);
  expect(errors).toEqual([]);
});
