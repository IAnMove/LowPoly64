import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('lowpoly64-lang', 'es'));
  await page.goto('/');
  await page.waitForFunction(() => window.__LOWPOLY64_READY__);
});

test('offline workshop programs, precise errors, undo/redo, drawing and one-click repairs preserve the scene', async ({
  page,
}, info) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const get = (s) => page.locator('#object-studio ' + s);
  await page.locator('#btn-object-studio').click();
  await get('[data-workshop] summary').click();
  for (const sample of ['rotor', 'bridge', 'case', 'plate']) {
    await get('[data-sample="' + sample + '"]').click();
    await get('[data-run]').click();
    await expect(get('[data-script-status]')).toContainText('Construido');
    await expect(get('[data-add]')).toBeEnabled();
    await expect(get('[data-error]')).toBeEmpty();
  }
  const previous = await get('#os-json').inputValue();
  await get('#os-script').fill('part = box(1,1,1)\npart | cut(2,2,2)');
  await get('[data-run]').click();
  await expect(get('[data-script-status]')).toContainText('Línea 2');
  expect(await get('#os-json').inputValue()).toBe(previous);
  await expect(get('[data-glb]')).toBeEnabled();
  const action = page.waitForEvent('download');
  await get('[data-svg]').click();
  const file = await action;
  const text = await readFile(await file.path(), 'utf8');
  expect(text).toContain('ALZADO');
  expect(text).not.toMatch(/NaN|Infinity/);
  const plan = await page.context().newPage();
  await plan.setContent(text);
  await plan.locator('svg').screenshot({ path: info.outputPath('plano.png') });
  await plan.close();
  await get('#os-script').fill('foot=box(2,1,2)\nlabel=box(1,.4,.4) | at(0,.73,0) | paint(trim)');
  await get('[data-run]').click();
  await expect(get('[data-repair]')).toBeVisible();
  await get('[data-repair]').click();
  await expect(get('[data-issues]')).toBeEmpty();
  await get('[data-undo]').click();
  await expect(get('[data-issues]')).toContainText('label');
  await get('[data-redo]').click();
  await expect(get('[data-issues]')).toBeEmpty();
  await get('#os-script').fill('tiles=bevel(1,.25,1) | repeat(20,1,0,0)');
  await get('[data-run]').click();
  await expect(get('[data-repair]')).toContainText('880 → 240');
  await get('[data-repair]').click();
  await expect(get('[data-stats]')).toContainText('240');
  expect(await page.evaluate(() => window.__LOWPOLY64_STATE__.userObjects.children.length)).toBe(0);
  expect(errors).toEqual([]);
});

test('rebuild a lateral windmill offline, change timing, add a follower and keep the drive after scene insertion', async ({
  page,
}, info) => {
  const get = (s) => page.locator('#object-studio ' + s);
  const recipe = async () => JSON.parse(await get('#os-json').inputValue());
  await page.locator('#btn-object-studio').click();
  await get('[data-base="windmill"]').click();
  await get('[data-field="blades"]').selectOption('6');
  await get('[data-field="shaft"]').selectOption('right');
  await get('[data-field="glazing"]').selectOption('back');
  await expect(get('[data-axis]')).toHaveValue('X');
  await get('[data-timing] summary').click();
  await get('[data-seconds]').fill('3.5');
  await get('[data-seconds]').press('Enter');
  await get('[data-seconds]').blur();
  await get('[data-pick]').selectOption('centro');
  await get('[data-motion]').selectOption('spin');
  await get('[data-axis]').selectOption('X');
  await get('[data-direction]').selectOption('-360');
  const current = await recipe();
  expect(current.motion).toMatchObject({
    target: 'aspas',
    pivot: 'eje',
    seconds: 3.5,
    axis: 'x',
    followers: [{ target: 'centro', kind: 'spin', axis: 'x', amount: -360 }],
  });
  await get('[data-play-motion]').click();
  await page.locator('#object-studio').screenshot({ path: info.outputPath('molino.png') });
  await get('[data-play-motion]').click();
  await get('[data-add]').click();
  expect(
    await page.evaluate(() => window.__LOWPOLY64_STATE__.selectedMesh.userData.animations[0].tracks.length),
  ).toBeGreaterThan(30);
});

test('mechanical linkages and stationary pivots survive native GLB round trips over a complete cycle', async ({
  page,
}) => {
  const report = await page.evaluate(async () => {
    const { assemblePlan } = await import('/src/modules/objects/plan-assembly.js');
    const { machinePlan } = await import('/src/modules/objects/mechanism-plan.js');
    const { buildObject, inspectObject, disposeObject } =
      await import('/src/modules/objects/object-review.js');
    const { exportGroupBuffer } = await import('/src/modules/agent/glb-artifact.js');
    const { parseGlbGroup } = await import('/src/modules/viewport/native-gltf.js');
    const { seekAnimation, stopAnimation } = await import('/src/modules/animation/animation.js');
    const report = [];
    for (const base of ['windmill', 'locomotive', 'factory', 'chest', 'walker', 'invention']) {
      const plan = machinePlan(base);
      if (base === 'windmill') Object.assign(plan, { shaft: 'left', blades: '3' });
      const recipe = assemblePlan(plan);
      const group = buildObject(recipe);
      const glb = await parseGlbGroup(await exportGroupBuffer(group), 'animated.glb');
      const { issues } = inspectObject(group);
      const sample = (object) => {
        const get = (name) => {
          const node = object.getObjectByName(name);
          if (!node) throw Error('Missing ' + name);
          return node;
        };
        const name = {
          windmill: 'aspas__spar',
          locomotive: 'bielas',
          factory: 'motor__mark',
          chest: 'cubierta__tapa',
          walker: 'piernaI__bota',
          invention: 'tip__blade',
        }[base];
        const node = get(name);
        const start = node.position.clone();
        const rotation = node.quaternion.clone();
        const reference = base === 'windmill' ? get('eje').position.clone() : null;
        const initial = base === 'locomotive' ? get('ruedas__munon').position.clone().sub(start) : null;
        let deviation = 0,
          travel = 0,
          orientation = 0;
        for (let i = 0; i <= 32; i++) {
          seekAnimation(object, 0, (recipe.motion.seconds * i) / 32);
          travel = Math.max(travel, node.position.distanceTo(start));
          orientation = Math.max(orientation, node.quaternion.angleTo(rotation));
          if (base === 'windmill')
            deviation = Math.max(
              deviation,
              Math.abs(node.position.distanceTo(reference) - start.distanceTo(reference)),
              get('eje').position.distanceTo(reference),
            );
          if (base === 'locomotive')
            deviation = Math.max(
              deviation,
              get('ruedas__munon').position.clone().sub(node.position).distanceTo(initial),
            );
          if (base === 'factory') {
            const a = get('motor__teeth').quaternion,
              b = get('salida__teeth').quaternion;
            deviation = Math.max(
              deviation,
              Math.abs(a.clone().multiply(b).angleTo(a.clone().identity()) - Math.PI / 8),
            );
          }
        }
        const closure = node.position.distanceTo(start);
        stopAnimation();
        return { travel, orientation, deviation, closure };
      };
      report.push({ base, issues, original: sample(group), restored: sample(glb) });
      disposeObject(group);
      disposeObject(glb);
    }
    return report;
  });
  for (const row of report) {
    expect(row.issues, row.base).toEqual([]);
    for (const result of [row.original, row.restored]) {
      expect(result.travel, row.base).toBeGreaterThan(0.04);
      expect(result.deviation, row.base).toBeLessThan(0.002);
      expect(result.closure, row.base).toBeLessThan(0.002);
      if (row.base === 'locomotive') expect(result.orientation).toBeLessThan(0.001);
      else expect(result.orientation, row.base).toBeGreaterThan(0.25);
    }
  }
});

test('MCP accepts compact workshop source and can revise a previous preview without inserting it', async ({
  page,
}) => {
  const results = await page.evaluate(async () => {
    const { createObjectCommandHandlers } = await import('/src/modules/agent/object-commands.js');
    const tools = createObjectCommandHandlers({ syncUi() {} });
    const initial = tools.preview_object({ recipe: 'a=box(3,1,3) | shell(top,.15)', render: false });
    const first = initial.data || initial.result;
    const revised = tools.preview_object({
      base: first.previewId,
      recipe: 'b=handle() | on(a)',
      render: false,
    });
    return [first, revised.data || revised.result];
  });
  expect(results[0]).toMatchObject({ inScene: false, pieces: 1 });
  expect(results[1]).toMatchObject({ inScene: false, pieces: 4 });
});
