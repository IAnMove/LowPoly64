// Render a scene/character JSON (ask.md / ask-character.md contracts) or a
// registry template into front/profile/three-quarter PNGs plus a JSON report.
//
// This closes the LLM self-correction loop: generate JSON -> npm run render --
// file.json -> look at the captures and the style-budget report -> fix -> repeat.
//
// Usage:
//   npm run render -- path/to/model.json [--out DIR] [--views front,profile,three-quarter,back]
//   npm run render -- --template n64_elf_hero_cm [--size 960x720] [--json]
//
// Output: one PNG per view and report.json in the output directory
// (default .tmp-render/<slug>/). The report is also printed to stdout;
// with --json, stdout carries only the report (logs go to stderr).

import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';
import { OBJECT_EXAMPLES } from '../src/modules/objects/object-examples.js';

const HOST = '127.0.0.1';
const PORT = Number(process.env.RENDER_PORT) || 41735;
const BASE_URL = `http://${HOST}:${PORT}/`;
const KNOWN_VIEWS = ['front', 'profile', 'three-quarter', 'back'];
const DEFAULT_VIEWS = ['front', 'profile', 'three-quarter'];

function usage(message) {
  if (message) console.error(`Error: ${message}\n`);
  console.error('Usage:');
  console.error('  npm run render -- <model.json> [--out DIR] [--views v1,v2] [--size WxH] [--json]');
  console.error('  npm run render -- --template <template-id> [--edition workshop|studio] [--out DIR] [--views v1,v2] [--size WxH] [--json]');
  console.error('  npm run render -- --example ' + Object.keys(OBJECT_EXAMPLES).join('|') + ' [--glb] [--out DIR] [--json]');
  console.error(`Views: ${KNOWN_VIEWS.join(', ')} (default: ${DEFAULT_VIEWS.join(', ')})`);
  process.exit(2);
}

function parseArgs(argv) {
  const options = {
    inputPath: null,
    templateId: null,
    edition: 'workshop',
    example: null,
    glb: false,
    out: null,
    views: [...DEFAULT_VIEWS],
    width: 960,
    height: 720,
    jsonOnly: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--template') {
      options.templateId = argv[++i] || usage('--template needs an id.');
    } else if (arg === '--edition') {
      options.edition = argv[++i];
      if (!['studio', 'workshop'].includes(options.edition)) usage('Expected --edition workshop or studio.');
    } else if (arg === '--example') {
      options.example = argv[++i];
      if (!Object.hasOwn(OBJECT_EXAMPLES, options.example)) usage('Unknown example.');
    } else if (arg === '--glb') {
      options.glb = true;
    } else if (arg === '--out') {
      options.out = argv[++i] || usage('--out needs a directory.');
    } else if (arg === '--views') {
      const raw = argv[++i] || usage('--views needs a comma-separated list.');
      options.views = [...new Set(raw.split(',').map((view) => view.trim()).filter(Boolean))];
      const unknown = options.views.filter((view) => !KNOWN_VIEWS.includes(view));
      if (unknown.length) usage(`Unknown views: ${unknown.join(', ')}`);
      if (!options.views.length) usage('--views needs at least one view.');
    } else if (arg === '--size') {
      const match = /^(\d{2,4})x(\d{2,4})$/.exec(argv[++i] || '');
      if (!match) usage('--size must look like 960x720.');
      options.width = Number(match[1]);
      options.height = Number(match[2]);
      if ([options.width, options.height].some(side => side < 16 || side > 4096)) {
        usage('--size requires dimensions between 16 and 4096 pixels.');
      }
    } else if (arg === '--json') {
      options.jsonOnly = true;
    } else if (arg.startsWith('--')) {
      usage(`Unknown option: ${arg}`);
    } else if (!options.inputPath) {
      options.inputPath = arg;
    } else {
      usage(`Unexpected argument: ${arg}`);
    }
  }
  if ([options.inputPath, options.templateId, options.example].filter(Boolean).length !== 1) {
    usage('Choose one JSON file, --template or --example.');
  }
  return options;
}

function slugify(value) {
  return String(value || 'render')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'render';
}

async function importIntoScene(page, { payloadText, templateId }) {
  return page.evaluate(async ({ payloadText: text, templateId: id }) => {
    const [{ state }, selection, { evaluateStyleBudget }] = await Promise.all([
      import('/src/modules/shared/state.js'),
      import('/src/modules/viewport/selection.js'),
      import('/src/modules/viewport/style-budget.js'),
    ]);

    selection.deselect();
    for (const child of [...state.userObjects.children]) {
      state.userObjects.remove(child);
    }

    let group = null;
    let format = null;
    let name = null;

    if (id) {
      const [{ TEMPLATE_REGISTRY }, { instantiateTemplateDefinition }] = await Promise.all([
        import('/src/modules/viewport/template-registry.js'),
        import('/src/modules/viewport/templates.js'),
      ]);
      const def = TEMPLATE_REGISTRY.find((entry) => entry.id === id);
      if (!def) {
        const near = TEMPLATE_REGISTRY
          .filter((entry) => entry.id.includes(id.slice(0, 6)))
          .slice(0, 5)
          .map((entry) => entry.id);
        return { success: false, error: `Template not found: ${id}${near.length ? ` (similar: ${near.join(', ')})` : ''}` };
      }
      group = instantiateTemplateDefinition(def);
      group.userData.name = def.name;
      group.name = def.name;
      state.userObjects.add(group);
      format = 'template';
      name = def.name;
    } else {
      // Drive the app's own import modal path so the render sees exactly
      // what a user pasting this JSON would see (validation included).
      const importer = await import('/src/modules/viewport/json-import.js');
      const { detectFormat } = await import('/src/modules/viewport/character-model.js');
      const textarea = document.getElementById('import-json-textarea');
      textarea.value = text;
      const result = await importer.handleImportSubmit();
      if (!result?.success) {
        return { success: false, error: result?.error || 'Import failed.' };
      }
      group = state.selectedMesh;
      try {
        const { isObjectRecipe } = await import('/src/modules/objects/object-design.js');
        const parsed = importer.parseModelJSON(text);
        format = isObjectRecipe(parsed) ? 'retrovisor-object' : detectFormat(parsed);
      } catch {
        format = 'unknown';
      }
      name = group?.userData?.name || group?.name || 'IMPORTED';
    }

    if (!group) return { success: false, error: 'Import produced no selectable group.' };
    selection.deselect();
    group.updateWorldMatrix(true, true);

    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    const headBox = { min: Infinity, max: -Infinity, found: false };
    const faceBox = { min: Infinity, max: -Infinity, found: false };
    let meshCount = 0;

    group.traverse((node) => {
      if (!node.isMesh || !node.geometry) return;
      meshCount += 1;
      node.geometry.computeBoundingBox();
      const bb = node.geometry.boundingBox;
      if (!bb) return;
      const parentName = String(node.parent?.userData?.name || node.parent?.name || '');
      const nodeName = String(node.userData?.name || node.name || '');
      const isHead = parentName === 'HEAD' || nodeName === 'HEAD';
      const isFace = /FACE|EYE|BROW|MOUTH/.test(parentName) || /FACE|EYE|BROW|MOUTH/.test(nodeName);
      const e = node.matrixWorld.elements;
      for (let i = 0; i < 8; i += 1) {
        const x = i & 1 ? bb.max.x : bb.min.x;
        const y = i & 2 ? bb.max.y : bb.min.y;
        const z = i & 4 ? bb.max.z : bb.min.z;
        const wx = (e[0] * x) + (e[4] * y) + (e[8] * z) + e[12];
        const wy = (e[1] * x) + (e[5] * y) + (e[9] * z) + e[13];
        const wz = (e[2] * x) + (e[6] * y) + (e[10] * z) + e[14];
        min[0] = Math.min(min[0], wx); max[0] = Math.max(max[0], wx);
        min[1] = Math.min(min[1], wy); max[1] = Math.max(max[1], wy);
        min[2] = Math.min(min[2], wz); max[2] = Math.max(max[2], wz);
        if (isHead) { headBox.found = true; headBox.min = Math.min(headBox.min, wz); headBox.max = Math.max(headBox.max, wz); }
        if (isFace) { faceBox.found = true; faceBox.min = Math.min(faceBox.min, wz); faceBox.max = Math.max(faceBox.max, wz); }
      }
    });

    if (!meshCount || !Number.isFinite(min[0])) {
      return { success: false, error: 'Imported group has no mesh geometry to render.' };
    }

    const center = {
      x: (min[0] + max[0]) * 0.5,
      y: (min[1] + max[1]) * 0.5,
      z: (min[2] + max[2]) * 0.5,
    };
    const size = {
      width: max[0] - min[0],
      height: max[1] - min[1],
      depth: max[2] - min[2],
    };
    // Characters store their face toward one Z side; use it to decide which
    // side "front" is. Plain objects default to +Z.
    let frontSign = 1;
    if (headBox.found && faceBox.found) {
      const headCenter = (headBox.min + headBox.max) * 0.5;
      const faceCenter = (faceBox.min + faceBox.max) * 0.5;
      frontSign = faceCenter < headCenter ? -1 : 1;
    }

    // The editor key light sits at +X/+Z, so characters facing -Z would
    // capture with their face in shadow. Clone the key light and aim a soft
    // fill from the face side so captures read clearly.
    const keyLight = state.scene.getObjectByProperty('isDirectionalLight', true);
    if (keyLight) {
      const fill = keyLight.clone();
      fill.intensity = keyLight.intensity * 0.85;
      fill.position.set(-5, 14, frontSign * 20);
      state.scene.add(fill);
    }

    const style = evaluateStyleBudget(group);
    const review = format === 'retrovisor-object'
      ? (await import('/src/modules/objects/object-review.js')).inspectObject(group)
      : undefined;
    window.__RENDER_CLI__ = { center, size, frontSign };

    // Keep editor chrome out of the canvas captures: only the canvas
    // itself should be visible inside #viewport.
    if (!document.getElementById('__render-cli-style__')) {
      const styleEl = document.createElement('style');
      styleEl.id = '__render-cli-style__';
      styleEl.textContent = `
        #toast-container { display: none !important; }
        #viewport > *:not(#canvas) { display: none !important; }
      `;
      document.head.appendChild(styleEl);
    }

    return {
      success: true,
      format,
      name,
      meshCount,
      pieceCount: group.children.length,
      bounds: { min, max, center, size },
      frontSign,
      style,
      review,
    };
  }, { payloadText, templateId });
}

async function frameView(page, view) {
  await page.evaluate(async (viewName) => {
    const [{ state }] = await Promise.all([
      import('/src/modules/shared/state.js'),
    ]);
    const info = window.__RENDER_CLI__;
    if (!info) throw new Error('Render state missing; import step did not run.');
    const { center, size, frontSign } = info;
    const span = Math.max(size.width, size.height, size.depth, 1);
    const distance = span * 1.65;
    const offsets = {
      front: [0, frontSign * distance],
      profile: [-frontSign * distance, 0],
      'three-quarter': [-frontSign * distance * 0.7, frontSign * distance * 0.7],
      back: [0, -frontSign * distance],
    };
    const [dx, dz] = offsets[viewName] || offsets.front;
    state.camera.position.set(center.x + dx, center.y + (span * 0.08), center.z + dz);
    state.orbitControls.target.set(center.x, center.y, center.z);
    state.orbitControls.update();
    await new Promise((resolve) => {
      let remaining = 3;
      const step = () => {
        remaining -= 1;
        if (remaining <= 0) { resolve(); return; }
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  }, view);
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const log = options.jsonOnly
    ? (...parts) => console.error(...parts)
    : (...parts) => console.log(...parts);

  let payloadText = options.example ? JSON.stringify(OBJECT_EXAMPLES[options.example], null, 2) : null;
  if (options.inputPath) {
    if (!fs.existsSync(options.inputPath)) usage(`File not found: ${options.inputPath}`);
    payloadText = fs.readFileSync(options.inputPath, 'utf8');
  }

  const startedAt = Date.now();
  const vite = await createServer({
    logLevel: 'warn',
    server: {
      host: HOST,
      port: PORT,
      hmr: false,
      watch: null,
      strictPort: true,
    },
  });

  let browser = null;
  try {
    log('[render] Starting Vite...');
    await vite.listen();
    log('[render] Launching Chromium...');
    browser = await chromium.launch({
      headless: true,
      executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH || undefined,
      args: ['--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'],
    });
    const page = await browser.newPage({ viewport: { width: options.width, height: options.height } });
    await page.goto(options.edition === 'studio' ? BASE_URL + '?catalog=studio' : BASE_URL, { waitUntil: 'load', timeout: 45000 });
    await page.waitForFunction(() => window.__LOWPOLY64_READY__ === true, null, { timeout: 45000 });

    log(`[render] Importing ${options.example || options.templateId || options.inputPath}...`);
    const imported = await importIntoScene(page, {
      payloadText,
      templateId: options.templateId,
    });
    if (!imported.success) {
      console.error(`Import failed: ${imported.error}`);
      process.exitCode = 1;
      return;
    }

    const slug = slugify(options.example || options.templateId || path.basename(options.inputPath, path.extname(options.inputPath)));
    const outDir = options.out || path.join('.tmp-render', options.templateId && options.edition === 'studio' ? slug + '-studio' : slug);
    fs.mkdirSync(outDir, { recursive: true });

    const canvas = page.locator('#canvas');
    const captures = [];
    if (imported.review) {
      const images = await page.evaluate(async ({ width, height, views }) => {
        const { renderObjectViews } = await import('/src/modules/objects/object-review.js');
        const { state } = await import('/src/modules/shared/state.js');
        return renderObjectViews(state.userObjects.children[0].clone(), width, height, views);
      }, options);
      for (const { view, data } of images) {
        const capturePath = path.join(outDir, `${slug}_${view}.png`);
        fs.writeFileSync(capturePath, Buffer.from(data, 'base64'));
        captures.push({ view, path: capturePath });
      }
    } else {
      for (const view of options.views) {
        await frameView(page, view);
        await page.waitForTimeout(120);
        const capturePath = path.join(outDir, `${slug}_${view}.png`);
        await canvas.screenshot({ path: capturePath, animations: 'disabled' });
        captures.push({ view, path: capturePath });
        log(`[render] Captured ${view} -> ${capturePath}`);
      }
    }
    if (options.example) fs.writeFileSync(path.join(outDir, slug + '.json'), payloadText);
    let glb;
    if (options.glb) {
      const data = await page.evaluate(async () => {
        const { glbArtifact } = await import('/src/modules/agent/glb-artifact.js');
        const { state } = await import('/src/modules/shared/state.js');
        return (await glbArtifact(state.userObjects.children[0], 'export')).data;
      });
      glb = path.join(outDir, slug + '.glb');
      fs.writeFileSync(glb, Buffer.from(data, 'base64'));
    }

    const report = {
      input: options.example ? { example: options.example }
        : options.templateId ? { templateId: options.templateId, edition: options.edition } : { file: options.inputPath },
      glb,
      review: imported.review,
      name: imported.name,
      format: imported.format,
      pieceCount: imported.pieceCount,
      meshCount: imported.meshCount,
      bounds: imported.bounds,
      style: imported.style,
      captures,
      durationMs: Date.now() - startedAt,
    };
    const reportPath = path.join(outDir, 'report.json');
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));

    if (options.jsonOnly) {
      console.log(JSON.stringify(report, null, 2));
    } else {
      const { style } = report;
      log(`Rendered "${report.name}" (${report.format}): ${report.meshCount} meshes, `
        + `${style.metrics.triangles} triangles, ${style.metrics.materialColors.length} flat colors, `
        + `max texture ${style.metrics.maxTextureSize}px.`);
      for (const warning of style.warnings) {
        log(`  [budget] ${warning.id}: ${warning.value} > ${warning.limit}`);
      }
      if (glb) log('GLB: ' + glb);
      for (const issue of imported.review?.issues || []) {
        if (!issue.metric) log('[review] ' + JSON.stringify(issue));
      }
      log(`Report: ${reportPath}`);
    }
  } catch (error) {
    console.error(error?.stack || error?.message || String(error));
    process.exitCode = 1;
  } finally {
    await browser?.close().catch(() => {});
    await vite.close().catch(() => {});
  }
}

await main();
