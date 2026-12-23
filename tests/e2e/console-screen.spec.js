import { test,expect } from '@playwright/test';
import { exportGLB } from '../../object-api.js';
import { compileWorkshop } from '../../src/modules/objects/workshop.js';
import { limitSoftwareRendering } from './helpers/scene-rendering.js';

test('a GLB without its design gets all three console screens and the native project retains the selection',async({page})=>{
  test.setTimeout(240000);
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',message=>{
    if(/Shader Error|WebGL: INVALID|Framebuffer is incomplete/.test(message.text()))errors.push(message.text());
  });
  await limitSoftwareRendering(page);
  await page.goto('/es/',{waitUntil:'domcontentloaded',timeout:120000});
  await page.waitForFunction(()=>window.__LOWPOLY64_READY__,null,{timeout:90000});
  const design=compileWorkshop('husk=bevel(2,1.8,.6) | paint(#485BA6)\nsun=sphere(.9) | front(husk) | paint(#D49746)');
  const data=exportGLB(design).glb;
  const report=await page.evaluate(async base64=>{
    const {importGlbFromBuffer}=await import('/src/modules/viewport/json-import.js');
    const {deselect}=await import('/src/modules/viewport/selection.js');
    const {editCamera}=await import('/src/modules/viewport/scene-settings.js');
    const result=await importGlbFromBuffer(Uint8Array.from(atob(base64),s=>s.charCodeAt(0)).buffer);
    if(!result.success)return result;
    deselect();
    editCamera({position:[1.2,1.2,4.7],target:[0,.55,0],fov:36});
    return result;
  },Buffer.from(data).toString('base64'));
  expect(report.success,report.error).toBe(true);
  const select=page.locator('#scene-display');
  await expect(select).toHaveValue('native');
  const read=()=>page.evaluate(async()=>{
    const {renderViewport}=await import('/src/modules/viewport/viewport-shot.js');
    const {stage,renderer,camera,userObjects}=window.__LOWPOLY64_STATE__;
    const ids=[];
    userObjects.traverse(mesh=>{if(mesh.isMesh)ids.push(mesh.geometry.uuid);});
    const canvas=renderer.domElement;
    const context=renderer.getContext();
    renderViewport(camera);
    const pixels=new Uint8Array(canvas.width*canvas.height*4);
    context.readPixels(0,0,canvas.width,canvas.height,context.RGBA,context.UNSIGNED_BYTE,pixels);
    let sum=0;
    for(let i=0;i<pixels.length;i+=28)sum=(Math.imul(sum,31)+pixels[i])>>>0;
    return {screen:stage.consoleScreen,ids,lighting:stage.lighting,camera:camera.position.toArray(),sum};
  });
  const first=await read();
  expect(first.ids.length).toBeGreaterThan(0);
  const hashes=new Set([first.sum]);
  for(const name of ['psx','n64','dreamcast']){
    await select.selectOption(name);
    const current=await read();
    expect(current).toMatchObject({screen:name,ids:first.ids,lighting:first.lighting});
    current.camera.forEach((v,i)=>expect(v).toBeCloseTo(first.camera[i],10));
    hashes.add(current.sum);
  }
  expect(hashes.size).toBe(4);
  await page.locator('#scene-undo').click();
  await expect(select).toHaveValue('n64');
  await page.locator('#scene-redo').click();
  await expect(select).toHaveValue('dreamcast');
  const result=await page.evaluate(async()=>{
    const {serializeScene,deserializeScene}=await import('/src/modules/viewport/persistence.js');
    const project=JSON.parse(JSON.stringify(serializeScene()));
    const objects=window.__LOWPOLY64_STATE__.userObjects;
    const before=objects.children[0];
    let rejected=false;
    try{await deserializeScene({...project,consoleScreen:'outside'});}catch{rejected=objects.children[0]===before;}
    const plain={...project};delete plain.consoleScreen;
    await deserializeScene(plain);
    const original=document.getElementById('scene-display').value;
    await deserializeScene(project);
    return {rejected,original,screen:project.consoleScreen};
  });
  expect(result).toEqual({rejected:true,original:'native',screen:'dreamcast'});
  await expect(select).toHaveValue('dreamcast');
  // Imported geometry has no AI recipe. A preview, an A/B move and changing
  // only the movie's display should leave the actual scene untouched.
  const movie=page.locator('#rv-take');
  const film=page.locator('#scene-camera-film');
  const frame=()=>movie.locator('canvas').evaluate(canvas=>{
    const data=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
    let sum=0;
    for(let i=0;i<data.length;i+=40)sum=(Math.imul(sum,31)+data[i])>>>0;
    return sum;
  });
  const scene=await read();
  await film.click();
  await expect(movie).toBeVisible({timeout:30000});
  await expect(movie.locator('[data-monitor]')).toHaveValue('dreamcast');
  await movie.locator('[data-size]').selectOption('portrait');
  await movie.locator('[data-monitor]').selectOption('psx');
  await movie.locator('[data-path]').selectOption('orbit');
  const start=await frame();
  await movie.locator('[data-position]').fill('350');
  expect(await frame()).not.toBe(start);
  await movie.locator('[data-mark]').click();
  await expect(movie).toHaveCount(0);
  await expect(select).toHaveValue('dreamcast');
  const after=await read();
  expect(after.ids).toEqual(scene.ids);
  after.camera.forEach((v,i)=>expect(v).toBeCloseTo(scene.camera[i],10));
  await page.evaluate(()=>{
    const {camera,orbitControls}=window.__LOWPOLY64_STATE__;
    camera.position.x+=1.3;
    orbitControls.update();
  });
  await film.click();
  await expect(movie.locator('[data-path]')).toHaveValue('marks');
  const initial=await frame();
  await movie.locator('[data-position]').fill('1000');
  expect(await frame()).not.toBe(initial);
  await movie.locator('[data-length]').fill('120');
  await expect(movie.locator('[data-record]')).toBeDisabled();
  await movie.locator('[data-mark]').click();
  await expect(movie.locator('[data-path] option[value=marks]')).toHaveCount(0);
  await movie.locator('[data-close]').click();
  await expect(movie).toHaveCount(0);
  expect(errors).toEqual([]);
});
