import fs from 'node:fs/promises';
import { test, expect } from '@playwright/test';
import { bootstrapApp, assertNoPageErrors } from './helpers/app.js';

for (const edition of ['workshop', 'studio']) test(edition + ' bundled models build with valid links, finite geometry, animations and binary GLB output', async ({
  page,
}, testInfo) => {
  test.setTimeout(360_000);
  await bootstrapApp(page, '/', { requireEditorModals: false });
  const audit = await page.evaluate(async (edition) => {
    const { getTemplateRegistry } = await import('/src/modules/viewport/template-registry.js');
    const TEMPLATE_REGISTRY = getTemplateRegistry(edition);
    const { instantiateTemplateDefinition } = await import('/src/modules/viewport/templates.js');
    const { glbArtifact } = await import('/src/modules/agent/glb-artifact.js');
    const { evaluateStyleBudget } = await import('/src/modules/viewport/style-budget.js');
    const issues = [],
      rows = [];
    for (const def of TEMPLATE_REGISTRY) {
      let group;
      try {
        const names = new Set(def.pieces.map((p) => p.name));
        if (names.size !== def.pieces.length) throw Error('duplicate part names');
        for (const p of def.pieces) {
          if (p.parent && !names.has(p.parent)) throw Error(p.name + ' has no parent ' + p.parent);
          for (const values of [p.position, p.scale, p.rotation, p.pivot]) {
            if (values && (values.length !== 3 || !values.every(Number.isFinite)))
              throw Error(p.name + ' invalid transform');
          }
        }
        for (const clip of def.animations || [])
          for (const { target } of clip.tracks) {
            if (target && !names.has(target)) throw Error('Animation target missing: ' + target);
          }
        group = instantiateTemplateDefinition(def);
        group.updateMatrixWorld(true);
        const nodes = new Set();
        group.traverse((node) => {
          nodes.add(node.name);
          nodes.add(node.userData.name);
        });
        for (const clip of group.userData.animations || [])
          for (const { target } of clip.tracks) {
            if (!target || !nodes.has(target)) throw Error('Missing rig pivot: ' + target);
          }
        for (const clip of group.userData.animationClips || []) {
          for (const track of clip.tracks) {
            if (
              !track.times.length ||
              !track.times.every(Number.isFinite) ||
              track.values.some((v) => typeof v === 'number' && !Number.isFinite(v))
            ) {
              throw Error('Invalid keyframes: ' + clip.name + ' / ' + track.name);
            }
          }
        }
        let meshCount = 0;
        group.traverse((node) => {
          if (!node.matrixWorld.elements.every(Number.isFinite)) throw Error(node.name + ' invalid matrix');
          if (!node.isMesh) return;
          meshCount++;
          const pos = node.geometry.getAttribute('position');
          if (!pos?.count || !pos.array.every(Number.isFinite))
            throw Error(node.parent.name + ' invalid geometry');
          const index = node.geometry.index;
          if (index?.array.some((i) => i >= pos.count)) throw Error(node.parent.name + ' invalid index');
        });
        if (!meshCount) throw Error('no visible meshes');
        if (def.pieces.some((p) => p.texture))
          await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        const { metrics } = evaluateStyleBudget(group);
        const blob = await glbArtifact(group, def.id);
        const bytes = Uint8Array.from(atob(blob.data), (c) => c.charCodeAt(0));
        const header = new DataView(bytes.buffer);
        if (
          header.getUint32(0, true) !== 0x46546c67 ||
          header.getUint32(4, true) !== 2 ||
          header.getUint32(8, true) !== bytes.length
        )
          throw Error('bad GLB header');
        const json = JSON.parse(
          new TextDecoder().decode(bytes.subarray(20, 20 + header.getUint32(12, true))),
        );
        if (!json.meshes?.length || !json.scenes?.length) throw Error('empty GLB');
        if (def.animations?.length && !json.animations?.length) throw Error('missing exported animations');
        const channels = (json.animations || []).flatMap((clip) =>
          clip.channels.map(({ target, sampler }) => ({
            node: json.nodes[target.node]?.name,
            path: target.path,
            sampler: clip.samplers[sampler],
          })),
        );
        if (channels.some((channel) => !channel.node)) throw Error('GLB animation missing its target node');
        for (const clip of def.animations || [])
          for (const track of clip.tracks) {
            if (track.property !== 'visible') continue;
            if (
              !channels.some(
                ({ node, path, sampler }) =>
                  node === track.target + '_VISIBILITY' &&
                  path === 'scale' &&
                  sampler.interpolation === 'STEP' &&
                  json.accessors[sampler.input].count === track.keyframes.length,
              )
            ) {
              throw Error('Lost visibility keys for ' + track.target);
            }
          }
        if (def.id === 'red_coin' || def.id === 'coin') {
          const spin = channels.find(({ node, path }) => node === 'COIN' && path === 'rotation');
          if (!spin || json.accessors[spin.sampler.input].count < 4) throw Error('Lost full coin rotation');
        }
        if (def.id === 'chicken_cm' && !channels.some(({ node }) => node === 'TAIL')) {
          throw Error('Missing bird tail animation');
        }
        rows.push({
          id: def.id,
          category: def.category,
          meshCount,
          triangles: metrics.triangles,
          bytes: bytes.length,
          clips: json.animations?.length || 0,
        });
      } catch (error) {
        issues.push([def.id, error.message]);
      } finally {
        group?.traverse((node) => {
          if (!node.isMesh) return;
          node.geometry.dispose();
          for (const mat of [node.material].flat()) {
            mat.map?.dispose();
            mat.dispose();
          }
        });
      }
    }
    return { edition, issues, rows, total: TEMPLATE_REGISTRY.length };
  }, edition);
  const report = testInfo.outputPath('template-audit.json');
  await fs.writeFile(report, JSON.stringify(audit, null, 2));
  await testInfo.attach('template-export-audit', { path: report, contentType: 'application/json' });
  expect(audit.issues).toEqual([]);
  expect(audit.rows.length).toBe(audit.total);
  expect(new Set(audit.rows.map((row) => row.id)).size).toBe(audit.total);
  expect(audit.total).toBeGreaterThanOrEqual(305);
  await assertNoPageErrors(page);
});
