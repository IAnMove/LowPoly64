// Build downloads from the static site and the verified Node kit only.
// Never archive the working tree, browser profiles, provider logs or local settings.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import JSZip from 'jszip';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const dist = join(root, 'dist');
const { version } = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
const dest = join(root, 'artifacts', 'release', 'v' + version);
const allowedPages = new Set([
  'index.html', 'es/index.html', 'en/index.html', 'help.html', 'speech-lab.html', 'version.json',
  'THIRD-PARTY-NOTICES.md', 'press-start-2p-OFL.txt',
]);
const assets = /^(assets|character-examples|console-previews|demos|speech-demo|template-thumbnails)\/.+\.(?:css|glb|js|json|jpg|md|mp4|png|svg|wav|webm|webp|woff2|zip)$/i;
const files = new Map();
for (const entry of await readdir(dist, { recursive: true, withFileTypes: true })) {
  if (entry.isDirectory()) continue;
  const path = join(entry.parentPath, entry.name);
  const name = relative(dist, path).split(sep).join('/');
  assert.ok(entry.isFile() && !name.split('/').some(s => s.startsWith('.')), name);
  assert.ok(allowedPages.has(name) || assets.test(name), 'Unexpected output in dist: ' + name);
  const data = await readFile(path);
  if (/\.(js|css|html|json|md|txt)$/i.test(name)) {
    assert.ok(!/(?:^|[^a-zA-Z])sk-[a-zA-Z0-9_-]{18,}|Bearer [a-zA-Z0-9._-]{18,}|BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY/.test(data.toString()),
      'Review possible credential in ' + name);
    assert.ok(!/(?:__retrovisor_device\/|RETROVISOR_LOCAL_(?:URL|API_KEY|MODEL)|\.retrovisor\/\.env|name="retrovisor-device")/.test(data.toString()),
      'Development-only connection present in ' + name);
  }
  files.set(name, data);
}
for (const name of allowedPages) assert.ok(files.has(name), 'Missing ' + name);
assert.deepEqual(JSON.parse(files.get('version.json').toString()),{version},'Run a fresh build before packaging this version.');
for (const name of ['index.html', 'es/index.html', 'en/index.html']) {
  const page = files.get(name).toString();
  const entry = page.match(/<script [^>]*src="\/(assets\/main-[^"]+\.js)"/)?.[1];
  assert.ok(entry && files.has(entry), 'Broken entry script in ' + name);
}

const local = new Map([...files].map(([name, data]) => ['dist/' + name, data]));
for(const path of ['scripts/preview-deepseek.mjs','scripts/retro-voices.ps1','docs/rodaje-retro.md',
  'src/data/psx/flash-shots.json','src/modules/agent/stage-guide.js','src/modules/shared/game-art.js']) {
  local.set(path,await readFile(join(root,path)));
}
for(const name of ['key-document.mjs','deepseek-box.html','direct-json.js']) {
  const path='src/modules/agent/'+name;
  local.set(path,await readFile(join(root,path)));
}
const scorecard = await readFile(join(root,'docs','benchmark','rv-02.csv'));
local.set('docs/benchmark/rv-02.csv',scorecard);
const prompts = await readFile(join(root,'docs','benchmark','rv-02.md'),'utf8');
local.set('docs/benchmark/rv-02.md',Buffer.from(prompts.replaceAll('](../',
  '](https://github.com/IAnMove/LowPoly64/blob/v'+version+'/docs/')));
local.set('README.txt', Buffer.from([
  'Retrovisor 3D v' + version,
  '',
  'Con Node 22 o posterior, ejecuta este comando desde la carpeta descomprimida.',
  'With Node 22 or newer, run this command in the extracted folder.',
  '',
  '    node scripts/preview-deepseek.mjs',
  'Si 5194 está ocupado, añade otro puerto al comando y usa la URL de la terminal.',
  'If 5194 is busy, append a different port to the command and use the printed URL.',
  '',
  'ES  http://127.0.0.1:5194/es/?studio=ai&provider=deepseek',
  'EN  http://127.0.0.1:5194/en/?studio=ai&provider=deepseek',
  '',
  'Rodaje retro sin clave / Replay the recorded scenes locally without a key',
  'Pulsa Reproducir para ver la escena. Elige Acabado para probar las tres consolas con el mismo diseño.',
  'En el andén pulsa Animar conversación. Para una toma sin diálogo abre Filmar cámara.',
  'Consulta docs/rodaje-retro.md para grabar vídeo con subtítulos y añadir voces locales si quieres.',
  'Use Reproducir to play the scene. The recordings contain no voice files. Voice input is optional.',
  ...['watch','platform','glassworks','diver','beacon','brigade'].map(id =>
    'http://127.0.0.1:5194/es/?studio=ai&provider=deepseek&trial='+id),
  '',
  'AI > Retos prepara encargos para comparar modelos. Nada se envía al elegir un reto.',
  'RV-02 · Desde cero. Consulta docs/benchmark/rv-02.md y puntúa cada modelo en docs/benchmark/rv-02.csv.',
  'RV-02 has 12 original briefs. Compare the same challenges across models with the included CSV.',
  'http://127.0.0.1:5194/es/?studio=ai&provider=deepseek&reto=ballena',
  'http://127.0.0.1:5194/es/?studio=ai&provider=deepseek&reto=patin',
  'http://127.0.0.1:5194/es/?studio=ai&provider=deepseek&reto=tranvia',
  'En RV-01 pulsa Abrir Muse 1.5 o Abrir Flash 4.1 para editar una respuesta sin usar cuota.',
  'AI > Retos prepares matching briefs. The archived results work without a key or a request.',
  'http://127.0.0.1:5194/es/?studio=ai&provider=deepseek&reto=sol',
  'http://127.0.0.1:5194/es/?studio=ai&provider=deepseek&reto=faro',
  'AI > Mi clave > Local. Pega la URL base, confirma la IP y pulsa Ver modelos para consultar tu servidor.',
  'Elige el ID de la lista o escríbelo. Muse y Mistral permiten ajustar el razonamiento y la salida.',
  'Corregir pide al modelo otra respuesta limitada a las líneas rechazadas. Puede tener coste.',
  'Choose Local to enter a Chat Completions base URL. Confirm the address, then use Ver modelos to list IDs.',
  'HTTP no cifra tu clave. Usa una clave dedicada solo en una red privada de confianza.',
  'For LAN models, use a dedicated key on a trusted network. Plain HTTP does not encrypt credentials.',
  '',
  'Pruebas de objetos sin clave / Free object previews',
  ...['kestrel','mareas','lucerna'].map(id => 'http://127.0.0.1:5194/es/?studio=ai&provider=deepseek&asset='+id),
  '',
  'Demos del tráiler sin clave / Replay the trailer demos without a key',
  ...[
    ['Reina / Queen', 'queen&shot=portrait&finish=ps2'],
    ['Ramen', 'stall&finish=psx'],
    ['Abadía / Abbey', 'abbey&theme=wisp&finish=psx'],
    ['Zorro / Fox', 'fox'],
  ].map(([label, query]) => label + '  http://127.0.0.1:5194/es/?studio=ai&provider=deepseek&trial=' + query),
  '',
  'Más ejemplos sin clave / More examples without a key',
  ...['atocha', 'actor', 'luna'].map(id => 'http://127.0.0.1:5194/es/?studio=ai&provider=deepseek&demo=flash-' + id),
  '',
  'Las peticiones nuevas se envían al proveedor elegido y pueden tener coste. Comprueba el destino antes de pegar tu clave.',
  'New requests go to your selected provider and can incur charges. Check the destination before pasting your API key.',
  'Ctrl+C para cerrar / Press Ctrl+C to stop.',
  '',
].join('\n')));

async function pack(entries) {
  const zip = new JSZip();
  for (const name of [...entries.keys()].sort()) {
    zip.file(name, entries.get(name), { date: new Date('2026-01-01T00:00:00Z'), createFolders: false });
  }
  const bytes = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', platform: 'UNIX' });
  const result = await JSZip.loadAsync(bytes, { checkCRC32: true });
  assert.equal(Object.keys(result.files).length, entries.size);
  for (const [name, data] of entries) {
    assert.ok((await result.file(name).async('nodebuffer')).equals(data), 'Corrupt file: ' + name);
  }
  return bytes;
}

const kit = 'retrovisor-object-v1.zip';
const portable = await readFile(join(root, 'artifacts', 'scene-reactor', kit));
const verified = await JSZip.loadAsync(portable, { checkCRC32: true });
for (const name of ['verify.mjs', 'object-api.mjs', 'sha256.json']) assert.ok(verified.file(name), name);

const downloads = new Map([
  ['retrovisor-web.zip', await pack(files)],
  ['retrovisor-local.zip', await pack(local)],
  [kit, portable],
  ['rv-02.csv', scorecard],
]);
await mkdir(dest, { recursive: true });
let sums = '';
for (const [name, bytes] of downloads) {
  await writeFile(join(dest, name), bytes);
  sums += createHash('sha256').update(bytes).digest('hex') + '  ' + name + '\n';
}
await writeFile(join(dest, 'SHA256SUMS.txt'), sums);
console.log(relative(root, dest), files.size + ' static files\n' + sums);
