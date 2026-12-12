import { build } from 'vite';
import fs from 'node:fs/promises';
import JSZip from 'jszip';
const archive = new JSZip();
const names = [
  'Molino del Alba',
  'Seis velas',
  'Tres velas',
  'Expreso del Norte',
  'La Fundición',
  'Cofre de viaje',
  'Bruno',
  'Estación meteo',
];
const datasets = [];
for (const folder of ['workshop-deepseek-r1', 'workshop-qwen3']) {
  const data = 'artifacts/' + folder + '/';
  const report = await fs.readFile(data + 'report.json', 'utf8');
  const rows = JSON.parse(report);
  const files = archive.folder(folder);
  files.file('report.json', report);
  if (rows.length !== names.length) throw new Error('Faltan resultados en ' + data);
  for (const [i, r] of rows.entries()) {
    r.title = names[i];
    r.file = r.expected || 'free';
    if (!/^[a-z0-9-]+$/.test(r.file)) throw new Error('Nombre de archivo inválido.');
    const read = async (ext) => {
      const name = r.file + '.' + ext;
      const bytes = await fs.readFile(data + name);
      files.file(name, bytes);
      return bytes.toString('base64');
    };
    r.png = 'data:image/png;base64,' + (await read('png'));
    r.glb = await read('glb');
    r.recipe = await read('json');
    r.seconds = JSON.parse(Buffer.from(r.recipe, 'base64').toString()).motion?.seconds || 2;
    r.svg = await read('svg');
  }
  datasets.push(rows);
}
const result = await build({
  configFile: false,
  publicDir: false,
  build: {
    write: false,
    minify: 'oxc',
    lib: { name: 'RetrovisorGallery', formats: ['iife'], entry: 'scripts/workshop-gallery/viewer.js' },
  },
});
const bundle = (Array.isArray(result) ? result[0] : result).output[0].code;
const html = await fs.readFile('scripts/workshop-gallery/index.html', 'utf8');
const license = await fs.readFile('node_modules/three/LICENSE', 'utf8');
await fs.writeFile(
  'artifacts/Retrovisor-Taller.html',
  html
    .replace('__CATALOG__', () => JSON.stringify(datasets).replaceAll('<', '\\u003c'))
    .replace('__APP__', () => bundle.replace(/<\/script/gi, '<\\/script')) +
    '\n<!-- Three.js\n' +
    license +
    '-->',
);
archive.file('Retrovisor-Taller.html', await fs.readFile('artifacts/Retrovisor-Taller.html'));
archive.file(
  'LEEME.txt',
  [
    'Extrae el ZIP y abre Retrovisor-Taller.html en un navegador con WebGL.',
    'Puedes comparar los mismos ocho encargos con DeepSeek R1 1,5B y Qwen3 4B.',
    'Cada carpeta incluye GLB animados, recetas JSON, vistas PNG y planos SVG en unidades de escena.',
    'Abre Retrovisor y pega una receta en Objetos con IA para cambiar piezas o movimientos.',
    'En report.json, fixed enumera las decisiones que tomó Retrovisor a partir de la descripción.',
    'Los tokens de salida corresponden al plan guiado. Retrovisor calcula las mallas y los movimientos.',
  ].join('\r\n'),
);
await fs.writeFile(
  'artifacts/Retrovisor-Taller.zip',
  await archive.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  }),
);
