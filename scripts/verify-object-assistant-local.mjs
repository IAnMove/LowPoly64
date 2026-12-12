// Run with npm run agent:dev already listening. Uses an installed Ollama model.
import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';

const origin = 'http://127.0.0.1:5176';
const model = process.argv[2] || 'deepseek-r1:1.5b';
const output = 'artifacts/deepseek';
const jobs = [
  ['robot', 'Robot de exploración naranja con ojos, ruedas, brazos y hélice arriba. Detalles blancos.'],
  ['game', 'Máquina recreativa morada de los 80 con pantalla y detalles amarillos.'],
  ['tower', 'Un faro rojo y blanco sobre una base de piedra, con una baliza en la punta.'],
  ['rover', 'Un vehículo explorador azul con ruedas grandes, dos faros y antena, detalles en naranja.'],
  ['camper', 'Furgoneta camper roja con molduras crema.'],
  ['kiosk', 'Un quiosco verde y dorado con tejado y una ventana al frente.'],
  ['fan', 'Ventilador de sobremesa de los años cincuenta. Elige tú la combinación de colores.'],
  [null, 'Un pequeño compañero de escritorio que me recuerde cuándo descansar. Quiero que tenga una personalidad alegre y un toque industrial.'],
];
const report = [];
await fs.mkdir(output, { recursive:true });
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH,
  args: ['--use-angle=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage();
  await page.goto(origin);
  await page.waitForFunction(() => window.__LOWPOLY64_READY__, null, { timeout: 90000 });
  for (const [expected, brief] of jobs) {
    const start = Date.now();
    const response = await fetch('http://127.0.0.1:47831/assistant/design', {
      method: 'POST', headers: { origin, 'content-type': 'application/json' },
      body: JSON.stringify({ model, brief }),
    });
    const data = await response.json();
    assert.ok(response.ok, data.error?.message);
    const ms = Date.now() - start;
    const { png, glb, recipe, ...metrics } = await page.evaluate(async plan => {
      const { assemblePlan } = await import('/src/modules/objects/plan-assembly.js');
      const { buildObject, inspectObject, disposeObject, renderObjectViews } = await import('/src/modules/objects/object-review.js');
      const { glbArtifact } = await import('/src/modules/agent/glb-artifact.js');
      const { parseGlbGroup } = await import('/src/modules/viewport/native-gltf.js');
      const recipe = assemblePlan(plan);
      const group = buildObject(recipe);
      try {
        const { pieces, triangles, issues } = inspectObject(group);
        const [view] = renderObjectViews(group, 512, 512, ['three-quarter']);
        const glb = (await glbArtifact(group, 'test')).data;
        const restored = await parseGlbGroup(Uint8Array.from(atob(glb), c => c.charCodeAt(0)).buffer, 'test.glb');
        const clips = restored.userData.animationClips.length;
        disposeObject(restored);
        return { recipe, png: view.data, glb, pieces, triangles, issues, clips };
      } finally { disposeObject(group); }
    }, data.plan);
    const path = output + '/' + (expected || 'free');
    await fs.writeFile(path + '.png', Buffer.from(png, 'base64'));
    await fs.writeFile(path + '.glb', Buffer.from(glb, 'base64'));
    await fs.writeFile(path + '.json', JSON.stringify(recipe, null, 2));
    report.push({ brief, expected, ...data, ms, ...metrics });
    console.log(expected || 'free', data.plan.base, ms, JSON.stringify(metrics));
  }
  assert.ok(report.every(row => (!row.expected || row.plan.base === row.expected) && row.pieces > 0 && !row.issues.length));
  for (const base of ['robot', 'tower', 'rover', 'fan']) {
    assert.ok(report.find(row => row.expected === base).clips, 'Missing motion on ' + base);
  }
  assert.deepEqual(report.at(-1).fixed, []);
} finally {
  await fs.writeFile(output + '/report.json', JSON.stringify(report, null, 2));
  await browser.close();
}
