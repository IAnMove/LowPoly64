import { expect, test } from '@playwright/test';
import { limitSoftwareRendering } from './helpers/scene-rendering.js';

test('guided Ollama design needs no tools, supports variants, insertion, timeline and animated GLB', async ({ page }, info) => {
  test.setTimeout(120000);
  const calls = [];
  await page.addInitScript(() => localStorage.setItem('lowpoly64-lang', 'es'));
  await page.route('**/agent/config', route => route.fulfill({ json: { assistantUrl:'/assistant', webSocketUrl:'ws://127.0.0.1:47899/unavailable' } }));
  await page.route('**/assistant/status', route => route.fulfill({ json:{ providers:{ ollama:{ configured:true, local:true } } } }));
  await page.route('**/assistant/probe', route => route.fulfill({ json:{
    endpoint:'http://192.168.0.15:11434', checks:{connection:{ models:['deepseek-r1:1.5b'] }},
  } }));
  await page.route('**/assistant/design', route => {
    calls.push(route.request().postDataJSON());
    return route.fulfill({ json: { plan:{
      base:'robot', paint:'orange', trim:'white', front:'eyes', top:'rotor', sides:'arms', stand:'wheels',
    } } });
  });
  await page.goto('/');
  await page.waitForFunction(() => window.__LOWPOLY64_READY__);
  await page.locator('.rv-agent-launcher').click({ timeout:15000 });
  await expect(page.locator('.rv-agent-provider')).toHaveValue('ollama');
  await page.locator('.rv-agent-address').fill('192.168.0.15');
  await page.getByRole('button',{ name:'MODELOS', exact:true }).click();
  await expect(page.locator('.rv-agent-picker')).toBeVisible();
  await page.locator('.rv-agent-create').click();
  await page.locator('#os-brief').fill('Robot naranja con hélice');
  await page.locator('[data-generate]').click();
  await expect(page.locator('[data-plan]')).toBeVisible();
  await expect(page.locator('#os-json')).toBeHidden();
  expect(calls).toEqual([{ model:'deepseek-r1:1.5b', baseUrl:'http://192.168.0.15:11434', brief:'Robot naranja con hélice' }]);
  await page.locator('#object-studio').screenshot({path:info.outputPath('design.png')});
  await page.locator('[data-field="paint"]').selectOption('green');
  await expect(page.locator('[data-field="paint"]')).toHaveValue('green');
  await page.locator('[data-motion]').selectOption('swing');
  await page.locator('[data-field="front"]').selectOption('screen');
  await expect(page.locator('[data-motion]')).toHaveValue('swing');
  await page.locator('#object-studio [data-undo]').click();
  await page.locator('#object-studio [data-undo]').click();
  await expect(page.locator('[data-field="front"]')).toHaveValue('eyes');
  await expect(page.locator('[data-motion]')).toHaveValue('spin');
  expect(calls).toHaveLength(1);
  await page.locator('[data-play-motion]').click();
  await expect(page.locator('[data-play-motion]')).toContainText('Parar');
  await page.locator('[data-play-motion]').click();
  expect(await page.evaluate(() => window.__LOWPOLY64_STATE__.userObjects.children.length)).toBe(0);
  await page.locator('#object-studio [data-add]').click();
  await expect(page.locator('#anim-progress')).toBeVisible();
  const report = await page.evaluate(async () => {
    const state = window.__LOWPOLY64_STATE__;
    const group = state.selectedMesh;
    const { exportGroupBuffer } = await import('/src/modules/agent/glb-artifact.js');
    const { parseGlbGroup } = await import('/src/modules/viewport/native-gltf.js');
    const { seekAnimation,stopAnimation } = await import('/src/modules/animation/animation.js');
    const { serializeGroupAsImportJSON } = await import('/src/modules/viewport/persistence.js');
    const { importObjectFromJSON } = await import('/src/modules/viewport/json-import.js');
    const check = object => {
      const rotor = object.getObjectByName('rotor');
      const start = rotor.quaternion.clone();
      seekAnimation(object,0,.3);
      const angle = rotor.quaternion.angleTo(start);
      stopAnimation();
      return angle;
    };
    const native = await parseGlbGroup(await exportGroupBuffer(group), 'robot.glb');
    const result = await importObjectFromJSON(JSON.stringify(serializeGroupAsImportJSON(group)));
    if (!result.success) throw new Error(result.error);
    return [check(group), check(native), check(state.selectedMesh)];
  });
  for (const angle of report) expect(angle).toBeCloseTo(Math.PI / 2, 3);
});

test('offline starter keeps four wheels on their axles through GLB export', async ({ page }) => {
  await limitSoftwareRendering(page);
  await page.goto('/');
  await page.waitForFunction(() => window.__LOWPOLY64_READY__);
  await page.locator('#btn-object-studio').click();
  const studio = page.locator('#object-studio');
  await studio.locator('[data-base="rover"]').click();
  await expect(studio.locator('[data-motion]')).toHaveValue('spin');
  await expect(studio.locator('select[data-axis]')).toHaveValue('X');
  await studio.locator('[data-library]').click();
  await studio.locator('[data-cancel]').click();
  await expect(studio.locator('[data-field="base"]')).toHaveValue('rover');
  await studio.locator('[data-add]').click();
  const report = await page.evaluate(async () => {
    const { exportGroupBuffer } = await import('/src/modules/agent/glb-artifact.js');
    const { parseGlbGroup } = await import('/src/modules/viewport/native-gltf.js');
    const { seekAnimation, stopAnimation } = await import('/src/modules/animation/animation.js');
    const original = window.__LOWPOLY64_STATE__.selectedMesh;
    const glb = await parseGlbGroup(await exportGroupBuffer(original),'rover.glb');
    return [original,glb].map(group => {
      const tires = [];
      group.traverse(node => { if (node.name.startsWith('wheels') && node.name.includes('tire') && !node.isMesh) tires.push(node); });
      const start = tires.map(t => ({ p:t.position.clone(), q:t.quaternion.clone() }));
      seekAnimation(group,0,.45);
      const result = tires.map((wheel,i) => ({ shift:wheel.position.distanceTo(start[i].p), angle:wheel.quaternion.angleTo(start[i].q) }));
      stopAnimation();
      return result;
    });
  });
  for (const wheels of report) {
    expect(wheels).toHaveLength(4);
    for (const wheel of wheels) {
      expect(wheel.shift).toBeLessThan(.00001);
      expect(wheel.angle).toBeCloseTo(Math.PI/2, 3);
    }
  }
});

test('an initially static object can acquire a new rotation key at an arbitrary time from the timeline', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => window.__LOWPOLY64_READY__);
  await page.evaluate(async () => {
    const { buildObject } = await import('/src/modules/objects/object-review.js');
    const { selectMesh } = await import('/src/modules/viewport/selection.js');
    const object = buildObject({ name:'A test', parts:[
      { name:'plank',shape:'box',size:[1,1,3],at:[0,.5,0],color:'body' },
    ] });
    window.__LOWPOLY64_STATE__.userObjects.add(object);
    selectMesh(object);
    await window.enterAnimationMode();
  });
  await page.locator('#anim-new-clip').click({ timeout:12000 });
  await expect(page.locator('#anim-mode-track-select')).toHaveValue('plank');
  await page.locator('#anim-mode-channel').selectOption('rotation');
  await page.locator('#anim-progress').evaluate(input => {
    input.value = '.25';
    input.dispatchEvent(new Event('input',{bubbles:true}));
  });
  await expect(page.locator('#anim-mode-keyframe-slider')).toHaveAttribute('max', '3');
  await page.locator('#anim-mode-keyframe-y').fill('70');
  await page.getByRole('button',{name:'SAVE FRAME',exact:true}).click();
  await expect.poll(() => page.evaluate(() => window.__LOWPOLY64_STATE__.animationModeObject.getObjectByName('plank').rotation.y))
    .toBeCloseTo(70*Math.PI/180, 4);
  const values = await page.evaluate(async () => {
    const state = window.__LOWPOLY64_STATE__;
    const object = state.animationModeObject;
    await window.exitAnimationMode();
    const { seekAnimation } = await import('/src/modules/animation/animation.js');
    const plank = object.getObjectByName('plank');
    const rest = plank.rotation.y;
    seekAnimation(object,0,.5);
    return [rest, plank.rotation.y, object.userData.animations[0].tracks[1].keyframes.map(key => key.time)];
  });
  expect(values[0]).toBeCloseTo(0, 4);
  expect(values[1]).toBeCloseTo(70*Math.PI/180, 4);
  expect(values[2]).toEqual([0,.5,2]);
});

test('editing an imported GLB key preserves every other track, hidden objects and exported motion', async ({ page }) => {
  test.setTimeout(120000);
  await page.goto('/');
  await page.waitForFunction(() => window.__LOWPOLY64_READY__);
  const report = await page.evaluate(async () => {
    const state = window.__LOWPOLY64_STATE__;
    const { buildObject } = await import('/src/modules/objects/object-review.js');
    const { assemblePlan } = await import('/src/modules/objects/plan-assembly.js');
    const { exportGroupBuffer } = await import('/src/modules/agent/glb-artifact.js');
    const { parseGlbGroup, serializeNativeGltfGroup, deserializeNativeGltfGroup } = await import('/src/modules/viewport/native-gltf.js');
    const { selectMesh } = await import('/src/modules/viewport/selection.js');
    const ui = await import('/src/modules/animation/anim-mode-ui.js');
    const original = buildObject(assemblePlan({ base:'tower', paint:'red', trim:'white', front:'window', top:'beacon', sides:'none', stand:'plinth' }));
    const native = await parseGlbGroup(await exportGroupBuffer(original), 'lighthouse.glb');
    original.visible = false;
    state.userObjects.add(original, native);
    selectMesh(native);
    ui.enterAnimationMode();
    const q = '#anim-mode-';
    const control = text => document.querySelector(q+text);
    const clip = native.userData.animationClips[0];
    const position = clip.tracks.find(t => t.name.endsWith('.position'));
    const before = JSON.stringify(position.values);
    const target = position.name.split('.')[0];
    control('track-select').value = target;
    control('channel').value = 'rotation';
    ui.animModeEditorChangeTrack();
    ui.animModeEditorJump(.75);
    const preview = native.getObjectByName(target).quaternion.toArray();
    control('keyframe-x').value = '35';
    control('keyframe-y').value = '0';
    control('keyframe-z').value = '0';
    ui.animModeEditorApply();
    const count = Number(control('keyframe-slider').max);
    const unchanged = JSON.stringify(position.values) === before;
    ui.exitAnimationMode();
    const loaded = await deserializeNativeGltfGroup(serializeNativeGltfGroup(native));
    const glb = await parseGlbGroup(await exportGroupBuffer(native), 'edited.glb');
    const rotations = [native,loaded,glb].map(obj => {
      const tracks = obj.userData.animationClips[0].tracks;
      const track = tracks.find(t => t.name.endsWith('.quaternion'));
      return { keys:tracks.length, x:track.createInterpolant().evaluate(.75)[0] };
    });
    return { count, preview, unchanged, hidden:!original.visible, rotations };
  });
  expect(report.count).toBeGreaterThan(20);
  expect(Math.abs(report.preview[1])).toBeCloseTo(Math.SQRT1_2, 3);
  expect(report.unchanged && report.hidden).toBe(true);
  for (const item of report.rotations) {
    expect(item.keys).toBe(2);
    expect(item.x).toBeCloseTo(Math.sin(35*Math.PI/360), 4);
  }
});
