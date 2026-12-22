import { chromium } from '@playwright/test';
import { createServer } from 'vite';
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import { bases, resolveCast } from '../src/modules/character-studio/cast/catalog.js';

const output = 'artifacts/cast';
const thumbs = 'src/assets/cast';
await fs.mkdir(output, { recursive: true });
const writeThumbs = process.argv.includes('--thumbnails');
if (writeThumbs) await fs.mkdir(thumbs, { recursive: true });
const server = await createServer({
  server: { host: '127.0.0.1', port: 41837, strictPort: true, hmr: false },
  logLevel: 'error',
});
let browser;
try {
  await server.listen();
  browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH,
    args: ['--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'],
  });
  const page = await browser.newPage({ viewport: { width: 1360, height: 900 } });
  page.on('pageerror', (e) => console.error(e.message.slice(0, 120)));
  await page.goto('http://127.0.0.1:41837/');
  await page.waitForFunction(() => window.__LOWPOLY64_READY__, null, { timeout: 60000 });
  await page.evaluate(async () => {
    const T = await import('/node_modules/three/build/three.module.js');
    const { buildCastGroup, disposeCast } = await import('/src/modules/character-studio/cast/builder.js');
    const { evaluateCharacterGroup } = await import('/src/modules/agent/character-commands.js');
    const { serializeGroupAsImportJSON } = await import('/src/modules/viewport/persistence.js');
    const { buildGroupFromDefinition } = await import('/src/modules/viewport/templates.js');
    const { glbArtifact } = await import('/src/modules/agent/glb-artifact.js');
    const { parseGlbGroup } = await import('/src/modules/viewport/native-gltf.js');
    const renderer = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
    const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 1000);
    const scene = new T.Scene();
    scene.add(new T.HemisphereLight(0xfff9f2, 0xb4c5ed, 1.85));
    for (const [x, y, z, c, p] of [
      [-4, 7, 5, 0xffebcf, 1.83],
      [6, 3, 1, 0xd1e4ff, 0.75],
      [2, 4, -5, 0x95c9ff, 2.1],
    ]) {
      const sun = new T.DirectionalLight(c, p);
      sun.position.set(x, y, z);
      scene.add(sun);
    }
    window.renderCast = async (plan) => {
      const group = buildCastGroup(plan);
      scene.add(group);
      const review = evaluateCharacterGroup(group);
      const json = serializeGroupAsImportJSON(group);
      const reopened = buildGroupFromDefinition(json);
      if (
        reopened.userData.animationClips?.length !== 16 ||
        evaluateCharacterGroup(reopened).triangles !== review.triangles
      )
        throw Error('Invalid JSON ' + plan.base);
      const glb = (await glbArtifact(group, plan.base)).data;
      const native = await parseGlbGroup(Uint8Array.from(atob(glb), (c) => c.charCodeAt(0)).buffer, 'cast.glb');
      const clips = native.userData.animationClips;
      const mixer = new T.AnimationMixer(native);
      const nodes = [];
      native.traverse((o) => {
        if (o.isMesh) nodes.push(o);
      });
      const moved = [];
      for (const clip of clips) {
        mixer.clipAction(clip).play();
        mixer.setTime(0);
        native.updateMatrixWorld(true);
        const pose = nodes.map((n) => n.matrixWorld.clone());
        for (const f of [0.17, 0.39, 0.72, 0.94]) {
          mixer.setTime(clip.duration * f);
          native.updateMatrixWorld(true);
          if (
            nodes.some((n, j) => n.matrixWorld.elements.some((v, k) => Math.abs(v - pose[j].elements[k]) > 0.0001))
          ) {
            moved.push(clip.name);
            break;
          }
        }
        mixer.stopAllAction();
      }
      const box = new T.Box3().setFromObject(group, true),
        mid = box.getCenter(new T.Vector3()),
        size = box.getSize(new T.Vector3());
      const shots = {};
      for (const [key, angle] of [
        ['portrait', -0.2],
        ['view', 0.45],
        ['back', Math.PI + 0.27],
      ]) {
        const face = key === 'portrait';
        renderer.setSize(face ? 152 : 420, face ? 152 : 540, false);
        const k = face ? size.y * 0.244 : size.y * 0.558;
        camera.left = (-k * renderer.domElement.width) / renderer.domElement.height;
        camera.right = -camera.left;
        camera.top = k;
        camera.bottom = -k;
        const target = mid.clone();
        if (face) target.y = box.max.y - k * 0.91;
        camera.position
          .copy(target)
          .add(new T.Vector3(Math.sin(angle), 0.054, Math.cos(angle)).multiplyScalar(15));
        camera.lookAt(target);
        camera.updateProjectionMatrix();
        renderer.render(scene, camera);
        shots[key] = renderer.domElement.toDataURL(face ? 'image/webp' : 'image/png', 0.96).split(',')[1];
      }
      scene.remove(group);
      for (const g of [group, native, reopened]) disposeCast(g);
      return { review, glb, json, shots, moved, clips: clips.map((clip) => clip.name) };
    };
  });
  const reports = [];
  for (const base of bases)
    for (const detail of ['full', 'lite']) {
      const plan = resolveCast({ base, detail });
      const { review, glb, json, shots, moved, clips } = await page.evaluate((p) => window.renderCast(p), plan);
      console.log(
        base,
        detail,
        review.triangles,
        review.valid,
        moved.length,
        clips.filter((s) => !moved.includes(s)).join(','),
      );
      const id = base + (detail === 'full' ? '' : '-lite');
      for (const [key, data] of Object.entries(shots)) {
        if (key === 'portrait') {
          if (detail === 'full' && writeThumbs)
            await fs.writeFile(thumbs + '/' + base + '.webp', Buffer.from(data, 'base64'));
        } else await fs.writeFile(output + '/' + id + '-' + key + '.png', Buffer.from(data, 'base64'));
      }
      await fs.writeFile(output + '/' + id + '.glb', Buffer.from(glb, 'base64'));
      await fs.writeFile(output + '/' + id + '.json', JSON.stringify(json));
      reports.push({ id, review, moved, clips });
      assert.ok(review.valid && clips.length === 16 && moved.includes('walk') && moved.includes('wave'));
    }
  await fs.writeFile(output + '/checks.json', JSON.stringify(reports, null, 2));
} finally {
  await browser?.close();
  await server.close();
}
