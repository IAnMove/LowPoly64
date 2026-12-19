import { build } from 'vite';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join, relative } from 'node:path';
import JSZip from 'jszip';
import { styles, exportGLB, capabilities, decorate, renderViews, renderCatalog, repair, matchReference, revise } from '../object-api.js';
import { assetExamples } from '../src/modules/objects/game-examples.js';
import { editableWorkshop } from '../src/modules/agent/direct-appearance.js';
import { prepareDirect } from '../src/modules/agent/deepseek-plan.js';
import { revisedInput, reviewSource } from '../src/modules/agent/direct-review.js';
import { reconnectReview } from '../src/modules/agent/direct-remount.js';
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
await add('dibujo-libre.md',await read('docs/dibujo-libre.md'));
await add('example.py',await read('scripts/object-kit/example.py'));
await add('blender_example.py',await read('scripts/object-kit/blender_example.py'));
await add('verify_blender.py',await read('scripts/object-kit/verify_blender.py'));
for (const name of ['verify_glb.py','quickstart.mjs','export_glb.py'])
  await add(name,await read('scripts/object-kit/'+name));
await json('catalog.json',capabilities({schema:true,workshop:true}));
await json('styles.json',styles());
const guide = [
  'Solo 4–18 líneas de Taller. Un objeto de ~800 triángulos. +Y arriba, +Z frente.',
  'style(id) al inicio. Estilo y motivos por fila.',
  ...Object.entries(styles().styles).map(([id,parts])=>id+' '+parts.join(' ')),
  'nombre=forma(ancho,alto,fondo) | modificador(). ID ASCII único. box bevel taper pyramid wedge cylinder cone sphere hex ring o motivo().',
  'at(x,y,z) o front(p,u,v), back(p), top(p), bottom(p), left(p), right(p). u,v de -1 a 1. Extremo tip(p,top).',
  'Primero las juntas, rod(a,b,.06) o beam(a@2,tip,b,center,.08). center, base o tip. @2 es la segunda copia.',
  'profile(1,1,.8,.5,1,.7) cerrado o con open(top). Franja band(p,.2,.3). ojo=spot(p,-.4,.1,.2,.3) | pair() y boca=stroke(p,.04,-.3,-.2,0,-.3,.3,-.2).',
  'paint(body) o trim, shadow, accent, light, brass, #RRGGBB. En box print(sign,TEXTO).',
  'mirror(x,p), row(4,x,.3), around(eje,8,z). Giro spin(5s,z).',
  'barra | fold(3s,z,pin,-30) gira todo el extremo libre sobre el centro de pin fijo.',
  'Ejemplo de sintaxis',
  'style(works)',
  'hull=bevel(2,1.3,.85)',
  'port=porthole(.83,.83,.2) | front(hull,-.68,0) | spin(5s,z)',
  'plate=box(.7,.23,.05) | front(hull,.7,.5) | print(sign,PORT)',
  'tip1=sphere(.16) | at(.82,.08,.72)',
  'lever=rod(plate,tip1,.07)',
].join('\n');
await add('agent.txt',guide+'\n');
const index=capabilities({compact:true});
await json('index.json',index);
// Keep the original first-page filenames and stable catalog numbers.
const pages={};
for (const family of ['shapes','components','templates']) {
  const ids=index[family].map(entry=>typeof entry==='string'?entry:entry.id);
  for (let start=0;start<ids.length;start+=20) {
    const {ok,issues,data,items}=renderCatalog({[family]:ids.slice(start,start+20),start:start+1});
    if (!ok) throw Error(JSON.stringify(issues));
    const page=start || family==='components' ? '-'+(start/20+1) : '';
    const file='catalog-'+family+page+'.png';
    await add(file,Buffer.from(data,'base64'));
    pages[file]=items;
  }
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
// Replay the same answers as the editor at packaging time. The portable API
// needs only the finished workshop programs, not a provider or a browser.
const trials=JSON.parse(await read('src/data/psx/flash-assemblies.json'));
const assemblies={};
for (const id of ['mouse','lamp']) {
  const {profile,reply,review}=trials[id];
  const corrections=[];
  const base=prepareDirect(profile,reply,corrections);
  let plan=base;
  if (review) {
    const input=revisedInput(reviewSource(base),review.reply,corrections,true);
    plan=reconnectReview(base,prepareDirect(profile,input,corrections),corrections);
  }
  if (plan.warnings.length) throw Error(id+' '+JSON.stringify(plan.warnings));
  const source=reviewSource(plan);
  const glb=exportGLB(source);
  if (!glb.ok) throw Error(id+' '+JSON.stringify(glb.issues));
  const path='examples/flash-'+id+(review?.motion?'-fold':'');
  await json(path+'.json',source);
  await add(path+'.glb',glb.glb);
  const preview=renderViews(source,{views:['three-quarter'],width:480});
  await add(path+'.png',Buffer.from(preview.views[0].data,'base64'));
  assemblies[id]={...trials[id],corrections,example:path+'.json'};
  // A local teaching example. Do not mix it into the recorded Flash answer.
  if (id==='lamp') {
    const rest=reviewSource(base);
    const still=exportGLB(rest);
    if (!still.ok) throw Error(JSON.stringify(still.issues));
    const stillView=renderViews(rest,{views:['three-quarter'],width:480});
    assemblies[id].original='examples/flash-lamp.json';
    await json('examples/flash-lamp.json',rest);
    await add('examples/flash-lamp.glb',still.glb);
    await add('examples/flash-lamp.png',Buffer.from(stillView.views[0].data,'base64'));
    const patch={edits:['arm2 | hinge(3s,z,joint2,-40) | carry(joint3,neck,shade,trim,bulb,glow)']};
    const pose=revisedInput(rest,patch,[],true);
    const moving=exportGLB(pose);
    if (!moving.ok) throw Error(JSON.stringify(moving.issues));
    await json('lamp-motion-patch.json',patch);
    await json('examples/lamp-motion.json',pose);
    await add('examples/lamp-motion.glb',moving.glb);
  }
}
await json('flash-assemblies.json',assemblies);
// Each entry separates the unedited reply from the local assembly and the
// reproducible source. Consumers can keep the short program for later edits.
const finishes=JSON.parse(await read('src/data/psx/flash-finishes.json'));
const painted={};
for (const id of ['fox','explorer']) {
  const trial=finishes[id], corrections=[];
  const plan=prepareDirect(trial.profile,trial.reply,corrections);
  if (plan.warnings.length) throw Error(id+' '+JSON.stringify(plan.warnings));
  const design={...plan.design,finish:trial.finish};
  const source={name:design.name,program:editableWorkshop(plan.program,design)};
  const asset=exportGLB(design);
  const fixed=repair(source);
  if (!asset.ok || !fixed.ok || !asset.glb.equals(exportGLB(fixed.design).glb) || !asset.glb.equals(exportGLB(source).glb))
    throw Error('Cannot replay painted '+id+' from the compact program.');
  const path='examples/flash-'+id;
  await json(path+'.json',design);
  await add(path+'.glb',asset.glb);
  const preview=renderViews(design,{views:['three-quarter'],width:480,height:480,studio:true});
  await add(path+'.png',Buffer.from(preview.views[0].data,'base64'));
  painted[id]={...trial,source,corrections,example:path+'.json'};
}
await json('flash-finishes.json',painted);
// Compact programs for the game profiles. Keep them separate from the
// recorded model replies and ship one packed GLB for an offline comparison.
for (const [id, {name, program}] of Object.entries(assetExamples))
  await json('examples/game-'+id+'.json',{name, program});
const {name,program}=assetExamples.lucerna;
const lantern=exportGLB({name,program},{game:true});
if (!lantern.ok || lantern.stats.batches!==1) throw Error('Game sample failed.');
await add('examples/game-lucerna.glb',lantern.glb);
await add('game.txt',[
  'Devuelve JSON {"name":"…","program":"…"} con un objeto original y una instrucción por línea en program.',
  'Primera línea finish(ps2plus) para pintura suave o finish(ps3) para relieve y reflejos.',
  'Y arriba, +Z frente. Primero la silueta, después capas unidas. Usa un acento luminoso.',
  'nombre=bevel(1,.8,.4) | paint(#285661) | material(metal) | detail(vents,5)',
  'También box(w,h,d) sphere(d) cylinder(d,h) ring(d,depth) profile(w,h,d,.5,1,.6).',
  'top(padre) front(padre,u,v) left(padre) con u,v entre -1 y 1, o at(x,y,z). mirror(x) y radial(6,y,padre).',
  'material(metal|paint|glass|light|rubber|wood|stone|cloth|leather).',
  'detail(panel|vents|grip|wrap|flute|inlay|scales|circuit[,1..24][,#hex]) sobre algunas piezas. No devuelvas píxeles.',
].join('\n')+'\n');
await json('sha256.json',checksums);
const smoke=execFileSync(process.execPath,['verify.mjs'],{cwd:portable,encoding:'utf8'});
const pipe=execFileSync(process.execPath,['object-bridge.mjs'],{cwd:portable,encoding:'utf8',
  input:JSON.stringify({version:1,op:'inspect',design:{template:'fan'}})+'\n'});
if (JSON.parse(pipe).triangles!==792) throw Error('Portable JSONL bridge mismatch.');
const bytes = await zip.generateAsync({type:'nodebuffer',compression:'DEFLATE',compressionOptions:{level:7}});
const dest = join(dir,'retrovisor-object-v1.zip');
await writeFile(dest,bytes);
console.log(smoke.trim(),relative(root,dest),bytes.length+' bytes');
