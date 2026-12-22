// Run with npm run agent:dev already listening. Uses an installed Ollama model.
import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';

const origin = 'http://127.0.0.1:5176';
// The same token as `npm run agent:dev`. A paired browser is not needed here.
const token = process.env.RETROVISOR_AGENT_TOKEN;
assert.ok(token, 'Set RETROVISOR_AGENT_TOKEN to the value used by npm run agent:dev.');
const model = process.argv.slice(2).find((arg) => !arg.startsWith('--')) || 'deepseek-r1:1.5b';
const workshop = process.argv.includes('--workshop');
const output = workshop
  ? 'artifacts/workshop-' + model.split(':')[0].replace(/[^a-z0-9-]/gi, '')
  : 'artifacts/deepseek';
const jobs = workshop
  ? [
      [
        'windmill',
        'Un molino con cuatro aspas giratorias en un eje en la cara frontal de la torre y una ventana a la derecha.',
        'front',
        'right',
        '4',
      ],
      [
        'windmill-left',
        'La ventana va delante. Coloca el eje a la izquierda de la torre. Monta seis aspas en él y hazlas girar.',
        'left',
        'front',
        '6',
      ],
      [
        'windmill-right',
        'Quiero tres aspas que giren en torno al eje que sale de la derecha de la torre. Pon la ventana en la parte trasera.',
        'right',
        'back',
        '3',
      ],
      ['locomotive', 'Locomotora de vapor verde y dorada con seis ruedas acopladas y cabina abierta.'],
      ['factory', 'Una fábrica roja con dos chimeneas, reloj y engranajes que giren en sentidos contrarios.'],
      ['chest', 'Un cofre de madera con tapa abombada y dos cierres dorados. Quiero abrirlo.'],
      ['walker', 'Un robot caminante naranja con ojos, pinzas y detalles blancos.'],
      [
        'invention',
        'Montaje libre. Inventa una pequeña estación meteorológica futurista de color turquesa con hélice en la punta e indicador frontal.',
      ],
    ]
  : [
      ['robot', 'Robot de exploración naranja con ojos, ruedas, brazos y hélice arriba. Detalles blancos.'],
      ['game', 'Máquina recreativa morada de los 80 con pantalla y detalles amarillos.'],
      ['tower', 'Un faro rojo y blanco sobre una base de piedra, con una baliza en la punta.'],
      ['rover', 'Un vehículo explorador azul con ruedas grandes, dos faros y antena, detalles en naranja.'],
      ['camper', 'Furgoneta camper roja con molduras crema.'],
      ['kiosk', 'Un quiosco verde y dorado con tejado y una ventana al frente.'],
      ['fan', 'Ventilador de sobremesa de los años cincuenta. Elige tú la combinación de colores.'],
      [
        null,
        'Un pequeño compañero de escritorio que me recuerde cuándo descansar. Quiero que tenga una personalidad alegre y un toque industrial.',
      ],
    ];
const report = [];
await fs.mkdir(output, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH,
  args: ['--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'],
});
try {
  const page = await browser.newPage();
  await page.goto(origin);
  await page.waitForFunction(() => window.__LOWPOLY64_READY__, null, { timeout: 90000 });
  for (const [expected, brief, shaft, glazing, blades] of jobs) {
    const start = Date.now();
    const response = await fetch('http://127.0.0.1:47831/assistant/design', {
      method: 'POST',
      headers: { origin, 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify({ model, brief }),
    });
    const data = await response.json();
    assert.ok(response.ok, data.error?.message);
    const ms = Date.now() - start;
    const { png, glb, svg, recipe, ...metrics } = await page.evaluate(async (plan) => {
      const { assemblePlan } = await import('/src/modules/objects/plan-assembly.js');
      const { buildObject, inspectObject, disposeObject, renderObjectViews } =
        await import('/src/modules/objects/object-review.js');
      const { glbArtifact } = await import('/src/modules/agent/glb-artifact.js');
      const { parseGlbGroup } = await import('/src/modules/viewport/native-gltf.js');
      const { workshopDrawing } = await import('/src/modules/objects/workshop-drawing.js');
      const recipe = assemblePlan(plan);
      const group = buildObject(recipe);
      try {
        const { pieces, triangles, issues } = inspectObject(group);
        const [view] = renderObjectViews(group, 512, 512, ['three-quarter']);
        const glb = (await glbArtifact(group, 'test')).data;
        const restored = await parseGlbGroup(
          Uint8Array.from(atob(glb), (c) => c.charCodeAt(0)).buffer,
          'test.glb',
        );
        const clips = restored.userData.animationClips.length;
        disposeObject(restored);
        return { recipe, png: view.data, glb, svg: workshopDrawing(group), pieces, triangles, issues, clips };
      } finally {
        disposeObject(group);
      }
    }, data.plan);
    const path = output + '/' + (expected || 'free');
    await fs.writeFile(path + '.png', Buffer.from(png, 'base64'));
    await fs.writeFile(path + '.glb', Buffer.from(glb, 'base64'));
    await fs.writeFile(path + '.svg', svg);
    await fs.writeFile(path + '.json', JSON.stringify(recipe, null, 2));
    report.push({ brief, expected, ...data, ms, ...metrics });
    console.log(expected || 'free', data.plan.base, ms, JSON.stringify(metrics));
    if (shaft) {
      const { plan } = data;
      assert.deepEqual(
        [plan.shaft, plan.glazing, plan.blades, recipe.motion.target, recipe.motion.pivot],
        [shaft, glazing, blades, 'aspas', 'eje'],
      );
    }
  }
  assert.ok(
    report.every(
      (row) =>
        (!row.expected || row.plan.base === row.expected.split('-')[0]) &&
        row.pieces > 0 &&
        !row.issues.length,
    ),
  );
  for (const base of workshop ? jobs.slice(0, -1).map((job) => job[0]) : ['robot', 'tower', 'rover', 'fan']) {
    assert.ok(report.find((row) => row.expected === base).clips, 'Missing motion on ' + base);
  }
  if (!workshop) assert.deepEqual(report.at(-1).fixed, []);
} finally {
  await fs.writeFile(output + '/report.json', JSON.stringify(report, null, 2));
  await browser.close();
}
