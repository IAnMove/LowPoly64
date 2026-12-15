import { build } from 'vite';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join, relative } from 'node:path';
import JSZip from 'jszip';
import { styles, exportGLB, capabilities, decorate, renderViews, renderCatalog, repair, matchReference, revise } from '../object-api.js';
import { wheelDesign, bandDesign, printDesign, radioDesign, radioReference } from '../tests/fixtures/object-bridge.js';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const dir = join(root,'artifacts','scene-reactor');
const portable = join(dir,'retrovisor-object-v1');
const result = await build({
  configFile:false, root, publicDir:false, logLevel:'error',
  build:{ write:false, minify:false, target:'node22',
    lib:{entry:'object-api.js',formats:['es']},
    rolldownOptions:{platform:'node',external:/^node:/},
  },
});
const files = [result].flat()[0].output;
const chunk = files.find((item)=>item.type==='chunk');
if (files.length !== 1 || chunk.dynamicImports.length || chunk.imports.some((id)=>!id.startsWith('node:')))
  throw Error('Expected a standalone Node module using builtins only.');
const modules = Object.keys(chunk.modules);
const dependencies = new Set(modules.map((path)=>path.replaceAll('\\','/').split('/node_modules/').at(1)?.split('/')[0]).filter(Boolean));
if (modules.some((p)=>/\.css$|template-registry|object-preview|browser-bridge/.test(p)))
  throw Error('A browser module leaked into the portable API.');
const read = (file)=>readFile(join(root,file),'utf8');
const zip = new JSZip();
const checksums = {};
async function add(path, data) {
  const full = join(portable,path);
  await mkdir(dirname(full),{recursive:true});
  await writeFile(full,data);
  zip.file(path,data,{date:new Date('2026-01-01T12:00:00Z'),createFolders:false});
  checksums[path] = createHash('sha256').update(data).digest('hex');
}
async function json(path, data) { await add(path, JSON.stringify(data,null,2)+'\n'); }
await add('object-api.mjs',chunk.code);
await add('object-bridge.mjs',(await read('scripts/object-bridge.mjs')).replace('../object-api.js','./object-api.mjs'));
await add('verify.mjs',await read('scripts/object-kit/verify.mjs'));
await add('README.md',await read('docs/object-api.md'));
await add('example.py',await read('scripts/object-kit/example.py'));
await add('blender_example.py',await read('scripts/object-kit/blender_example.py'));
await add('verify_blender.py',await read('scripts/object-kit/verify_blender.py'));
for (const name of ['verify_glb.py','quickstart.mjs','export_glb.py'])
  await add(name,await read('scripts/object-kit/'+name));
await json('catalog.json',capabilities({schema:true,workshop:true}));
await json('styles.json',styles());
const guide = [
  'Devuelve entre 4 y 18 líneas de Taller sin explicaciones. Crea un objeto original de unos 800 triángulos. Y hacia arriba, +Z al frente. Empieza por la silueta y reutiliza piezas.',
  'Empieza con style(id). La primera palabra de cada fila es el id. Mezcla motivos de cualquier familia.',
  ...Object.entries(styles().styles).map(([id,parts])=>id+' '+parts.join(' ')),
  'Usa nombre=forma(ancho,alto,fondo) o nombre=motivo(). Nombres únicos en ASCII. Formas disponibles box bevel taper pyramid wedge cylinder cone sphere hex ring. Encadena con |.',
  'Apoya en una pieza anterior con on(base), under(base), left(base), right(base), back(base) o front(base). Opcional front(base,u,v) con u,v entre -1 y 1.',
  'Aplica paint(color) con body, trim, shadow, accent, light, brass o #RRGGBB. Rotula una box con print(sign,TEXTO).',
  'Copia con mirror(x,base), row(4,x,.3) o around(eje,8,z). Giro con spin(5s,z).',
  'Ejemplo de sintaxis',
  'style(works)',
  'hull=bevel(2,1.3,.85)',
  'port=porthole(.83,.83,.2) | front(hull,-.68,0) | spin(5s,z)',
  'plate=box(.7,.23,.05) | front(hull,.7,.5) | print(sign,PORT)',
].join('\n');
await add('agent.txt',guide+'\n');
const index=capabilities({compact:true});
await json('index.json',index);
const componentIDs=index.components.map((c)=>c.id);
const sheets={
  shapes:{shapes:index.shapes},
  ...Object.fromEntries(Array.from({length:Math.ceil(componentIDs.length/20)},(_,i) => [
    'components-'+(i+1),{components:componentIDs.slice(i*20,i*20+20),start:i*20+1},
  ])),
  templates:{templates:index.templates.map((t)=>t.id)},
};
const pages={};
for (const [page,options] of Object.entries(sheets)) {
  const {ok,issues,data,items}=renderCatalog(options);
  if (!ok) throw Error(JSON.stringify(issues));
  const file='catalog-'+page+'.png';
  await add(file,Buffer.from(data,'base64'));
  pages[file]=items;
}
await json('catalog-images.json',pages);
const astrolabe = { name:'Astrolabio', program:[
  'style(aether)',
  'base=bevel(2.4,.18,1.35) | paint(shadow)',
  'post=fluting(.67,.58,.32) | on(base)',
  'disc=cylinder(2.22,.21,2.22) | rotate(90,0,0) | on(post) | paint(shadow)',
  'halo=aureole(2,2,.19) | front(disc) | spin(8s,z)',
  'rose=lotus(.88,.88,.29) | front(disc) | spin(4s,z,self,-360)',
].join('\n') };
await json('examples/astrolabe.json',astrolabe);
for (const [id,design] of [['astrolabe',astrolabe],['print',printDesign]]) {
  const built = exportGLB(design);
  if (!built.ok) throw Error(JSON.stringify(built.issues));
  await add('examples/'+id+'.glb',built.glb);
}
const dial=renderViews(astrolabe,{views:['three-quarter'],width:512});
await add('examples/astrolabe.png',Buffer.from(dial.views[0].data,'base64'));
const [rack,door]=capabilities({workshop:true}).workshop.examples;
await json('examples/rack.json',rack);
await json('examples/door.json',door);
await json('radio-reference.json',radioReference);
const proposal=matchReference(radioDesign,radioReference).proposal;
const fittedRadio=revise(radioDesign,proposal.patch).design;
for (const [name,design] of [['radio',radioDesign],['radio-fitted',fittedRadio]]) {
  await json('examples/'+name+'.json',design);
  const view=renderViews(design,{views:['front'],width:480,height:260}).views[0];
  await add('examples/'+name+'.png',Buffer.from(view.data,'base64'));
}
let notices = 'Retrovisor 3D · bundled dependencies\n';
for (const name of [...dependencies].sort()) {
  const meta = JSON.parse(await read('node_modules/'+name+'/package.json'));
  notices += '\n'+name+' '+meta.version+'\n'+await read('node_modules/'+name+'/LICENSE')+'\n';
}
// The generated texture encoder uses the copy bundled with Three.js.
const fflate=await read('node_modules/three/examples/jsm/libs/fflate.module.js');
notices+='\n'+fflate.slice(0,fflate.indexOf('*/')+2)+'\n';
await add('THIRD-PARTY-NOTICES.txt',notices);
for (const [id, design] of Object.entries({'mount-gap':wheelDesign, stripe:bandDesign})) {
  await json('examples/'+id+'.json',design);
  const fixed = repair(design);
  await json('examples/'+id+'-repaired.json',fixed.design);
  for (const view of renderViews(fixed.design,{width:320}).views)
    await add('examples/'+id+'-'+view.id+'.png',Buffer.from(view.data,'base64'));
}
await json('examples/print.json', printDesign);
for (const view of renderViews(printDesign,{width:480}).views)
  await add('examples/print-'+view.id+'.png',Buffer.from(view.data,'base64'));
const demos=JSON.parse(await read('src/data/psx/object-plans.json'));
// Keep model-authored source and local corrections separate and replayable.
// The portable bundle never includes the provider log, session or machine paths.
await json('flash-programs.json',Object.fromEntries(Object.entries(demos).map(([id,item])=>[
  id,{model:item.model,variant:item.variant,prompt:item.prompt,usage:item.usage,draft:item.draft,
    source:{name:item.design.name,program:item.program},options:item.options,changes:item.changes,
    appliedOnInsert:item.appliedOnInsert,...(item.assisted?{assisted:item.assisted}:{})},
])));
for (const [id, item] of Object.entries(demos)) {
  await json('examples/'+id+'.json',item.design);
  const glb=exportGLB(item.design);
  if (!glb.ok) throw Error('Could not export '+id);
  await add('examples/'+id+'.glb',glb.glb);
  const preview=renderViews(item.design,{width:480,views:['three-quarter']});
  await add('examples/'+id+'.png',Buffer.from(preview.views[0].data,'base64'));
}
const kiosk = decorate(demos['flash-quiosco'].design).design;
await json('examples/flash-quiosco-psx.json',kiosk);
for (const [i,time] of [0,1.5].entries()) {
  const view=renderViews(kiosk,{width:512,height:480,time,focus:['body','roof','awning'],
    views:['three-quarter']}).views[0];
  await add('examples/flash-quiosco-psx-'+(i ? 'open':'rest')+'.png',Buffer.from(view.data,'base64'));
}
await json('sha256.json',checksums);
const smoke=execFileSync(process.execPath,['verify.mjs'],{cwd:portable,encoding:'utf8'});
const pipe=execFileSync(process.execPath,['object-bridge.mjs'],{cwd:portable,encoding:'utf8',
  input:JSON.stringify({version:1,op:'inspect',design:{template:'fan'}})+'\n'});
if (JSON.parse(pipe).triangles!==792) throw Error('Portable JSONL bridge mismatch.');
const bytes = await zip.generateAsync({type:'nodebuffer',compression:'DEFLATE',compressionOptions:{level:7}});
const dest = join(dir,'retrovisor-object-v1.zip');
await writeFile(dest,bytes);
console.log(smoke.trim(),relative(root,dest),bytes.length+' bytes');
