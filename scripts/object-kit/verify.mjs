import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { draw, drawingGuide, edit, styles, exportGLB, createObjectSession, capabilities, compile, inspect, repair, revise, decorate, matchReference, renderViews, renderCatalog, sampleMotion } from './object-api.mjs';

const checks=JSON.parse(await readFile(new URL('./sha256.json',import.meta.url),'utf8'));
for (const [file,expected] of Object.entries(checks)) {
  assert.match(file,/^(examples\/)?[a-zA-Z0-9._-]+$/);
  const bytes=await readFile(new URL('./'+file,import.meta.url));
  assert.equal(createHash('sha256').update(bytes).digest('hex'),expected,file);
}
const guide = await readFile(new URL('./agent.txt',import.meta.url),'utf8');
assert.ok(Buffer.byteLength(guide) < 1250);
assert.ok(guide.includes('rod(a,b,.06)') && guide.includes('beam(a@2,tip,b,center,.08)'));
for (const family of Object.values(styles().styles))
  for (const id of family) assert.ok(guide.includes(id));
const starter = compile({ program: guide.split('Ejemplo de sintaxis\n').at(-1) });
assert.ok(starter.ok, JSON.stringify(starter.issues));
assert.equal(starter.joints.length, 1);
assert.ok(starter.triangles < 800);
assert.match(drawingGuide('object','ps2plus','contour'),/pad z,depth/);
const strokes = { name: 'Pliegue', draw: [
  'fondo #1A556A pad 0,14 -18,2 -9,28 0,21 9,28 18,2 0,-12',
  'borde #E6A555 line@fondo 2 -38,8 0,-36 38,8'
]};
const drawn=draw(strokes,{profile:'object',finish:'ps2plus'});
assert.ok(drawn.ok,JSON.stringify(drawn.issues));
assert.deepEqual(drawn.drawing.sourceRows,[[0],[1]]);
assert.ok(drawn.design.parts.every(p=>!p.use));
assert.ok(exportGLB(drawn.design).ok);
assert.match(drawingGuide('actor','ps2plus','paint'),/\| border/);
const ink=draw({name:'Prueba',draw:['p* #DF6542 pad 0,10 12,4 17,26 28,34 36,19 24,8 | border #FADE4E 6,4']},{adjust:false});
assert.ok(ink.ok,JSON.stringify(ink.issues));
assert.equal(ink.design.parts[0].marks[0].op,'border');
assert.equal(ink.pieceCount,2);
assert.ok(exportGLB(ink.design).ok);
assert.match(drawingGuide('object','ps2plus','paint',1024),/8-12 strings/);
const portPlate=draw({name:'Portilla',draw:[
  'panel #27445A sheet 3 0,0,0 48,0,0 48,24,16 0,24,16 | hole 0,0 42 | border #EDBA5C 4',
]},{adjust:false});
assert.ok(portPlate.ok,JSON.stringify(portPlate.issues));
assert.equal(portPlate.design.parts[0].holes[0].length,12);
assert.ok(exportGLB(portPlate.design).ok);
assert.equal(draw({name:'Componente',program:['a=box(1,1,1)']}).ok,false);
const details=compile({program:[
  'base=profile(1,1,.8,.5,1,.7)',
  'ojo=spot(base,-.4,.1,.2,.3) | pair()',
  'boca=stroke(base,.04,-.3,-.2,0,-.3,.3,-.2)',
  'casco=bevel(.72,.18,.6) | top(base)',
  'franja=band(casco,.2,.3)',
].join('\n')});
assert.ok(details.ok,JSON.stringify(details.issues));
assert.equal(details.pieceCount,6);
assert.ok(exportGLB(details.design).ok);
const index = capabilities();
assert.equal(index.version,1);
for (const shape of index.shapes) assert.ok(compile(index.shapeExamples[shape]).ok,shape);
const images=JSON.parse(await readFile(new URL('./catalog-images.json',import.meta.url),'utf8'));
for (const family of ['shapes','components','templates']) {
  const ids=index[family].map(entry=>typeof entry==='string'?entry:entry.id);
  const pages=Object.entries(images).filter(([id])=>id.startsWith('catalog-'+family));
  assert.deepEqual(pages.flatMap(([,items])=>items.map(item=>item.id)),ids);
  for (let start=0;start<ids.length;start+=20) {
    const sheet=renderCatalog({[family]:ids.slice(start,start+20),start:start+1});
    const [file,items]=pages[start/20];
    assert.deepEqual(sheet.items,items);
    assert.equal(items[0].number,start+1);
    assert.ok(sheet.data.startsWith('iVBOR'));
    assert.equal((await readFile(new URL('./'+file,import.meta.url))).toString('base64'),sheet.data);
  }
}
assert.equal(images['catalog-shapes.png'][0].number,1);
assert.equal(images['catalog-components-2.png'][0].number,21);
assert.equal(images['catalog-components-3.png'][0].number,41);
assert.deepEqual(JSON.parse(await readFile(new URL('./styles.json',import.meta.url),'utf8')),styles());
for (const [id,components] of Object.entries(styles().styles))
  assert.deepEqual(renderCatalog({style:id}).items.map(i=>i.id),components);
assert.ok(capabilities({compact:true}).components.some((c)=>c.id==='wheel'));
for (const family of index.families) {
  assert.ok(family.examples.length >= 2);
  for (const example of family.examples) {
    const a=compile(example), b=compile(example);
    assert.ok(a.ok,JSON.stringify(a.issues));
    assert.deepEqual(a,b);
    assert.ok(a.triangles && a.pieces.length);
  }
}
for (const t of index.templates) assert.ok(compile({template:t.id}).ok,t.id);
const load = async (id) => JSON.parse(await readFile(new URL('./examples/'+id+'.json',import.meta.url),'utf8'));
for (const file of await readdir(new URL('./examples/',import.meta.url))) {
  if (file.endsWith('.json') && checks['examples/'+file]) assert.ok(compile(await load(file.slice(0,-5))).ok,file);
}
const lantern=exportGLB(await load('game-lucerna'),{game:true});
assert.ok(lantern.ok && lantern.stats.materials===1 && lantern.stats.batches===1);
assert.deepEqual(lantern.glb,await readFile(new URL('./examples/game-lucerna.glb',import.meta.url)));
assert.equal(exportGLB(await load('game-kestrel'),{game:true}).stats.batches,3);
const assemblies=JSON.parse(await readFile(new URL('./flash-assemblies.json',import.meta.url),'utf8'));
for (const [id,pieces,triangles] of [['mouse',43,2520],['lamp',15,856]]) {
  const example=await load('flash-'+id);
  assert.equal(assemblies[id].original ?? assemblies[id].example,'examples/flash-'+id+'.json');
  assert.equal(example.name,assemblies[id].reply.name);
  const check=compile(example);
  assert.equal(check.pieceCount,pieces);
  assert.equal(check.triangles,triangles);
  assert.deepEqual(exportGLB(example).glb,await readFile(new URL('./examples/flash-'+id+'.glb',import.meta.url)));
}
const far=exportGLB(await load('game-lucerna'),{game:true,lod:2});
assert.equal(far.stats.lod,2);
assert.ok(far.stats.triangles<lantern.stats.triangles && far.stats.atlas<=512);
const painted=JSON.parse(await readFile(new URL('./flash-finishes.json',import.meta.url),'utf8'));
for (const [id,pieces,triangles] of [['fox',42,2664],['explorer',34,2476]]) {
  const recipe=painted[id];
  const example=await load('flash-'+id);
  assert.equal(recipe.example,'examples/flash-'+id+'.json');
  assert.equal(example.finish,recipe.finish);
  const check=compile(example);
  assert.equal(check.pieceCount,pieces);
  assert.equal(check.triangles,triangles);
  assert.ok(check.materials.some(material=>material.texture));
  const saved=await readFile(new URL('./examples/flash-'+id+'.glb',import.meta.url));
  assert.deepEqual(exportGLB(example).glb,saved);
  assert.deepEqual(exportGLB(recipe.source).glb,saved);
  assert.deepEqual(exportGLB(repair(recipe.source).design).glb,saved);
}
const flashArm=await load('flash-lamp-fold');
const recorded=assemblies.lamp;
assert.equal(recorded.example,'examples/flash-lamp-fold.json');
const byFlash=edit(await load('flash-lamp'),recorded.review.reply.edits[0]);
assert.ok(byFlash.ok,JSON.stringify(byFlash.issues));
assert.deepEqual(byFlash.design.motion,compile(flashArm).design.motion);
const clip=exportGLB(flashArm);
assert.equal(clip.stats.joints,7);
assert.equal(clip.stats.animations,1);
assert.deepEqual(clip.glb,await readFile(new URL('./examples/flash-lamp-fold.glb',import.meta.url)));
const articulated=await load('lamp-motion');
const lampPatch=JSON.parse(await readFile(new URL('./lamp-motion-patch.json',import.meta.url),'utf8'));
const sourceLamp=await load('flash-lamp');
assert.equal(compile(sourceLamp).joints.length,0);
const reanimated=edit(sourceLamp,lampPatch.edits.join('\n'));
assert.ok(reanimated.ok,JSON.stringify(reanimated.issues));
assert.deepEqual(reanimated.design.motion,compile(articulated).design.motion);
const elbow=exportGLB(articulated);
assert.equal(elbow.stats.joints,7);
assert.equal(elbow.stats.animations,1);
assert.deepEqual(elbow.glb,await readFile(new URL('./examples/lamp-motion.glb',import.meta.url)));
for (const id of ['astrolabe','print']) {
  const asset = exportGLB(await load(id));
  assert.equal(asset.stats.animations,1);
  assert.deepEqual(asset.glb,await readFile(new URL('./examples/'+id+'.glb',import.meta.url)));
  assert.equal(JSON.parse(JSON.stringify(asset)).glb,undefined);
}
const short = createObjectSession({summary:true,keep:true});
const dial = await load('astrolabe');
assert.ok(short.request({version:1,op:'compile',design:dial}).ok);
const recolored=short.request({version:1,op:'edit',edits:'post | style(deco)'});
assert.equal(recolored.stats.pieces,compile(dial).pieceCount);
assert.equal(recolored.design,undefined);
assert.equal(short.request({version:1,op:'exportGLB'}).issues[0].code,'OUTPUT_DISABLED');
assert.ok(edit(dial,{part:'post',style:'deco'}).ok);
assert.match(styles({paints:true}).paints.brass,/^#[0-9a-f]{6}$/i);
const cog = compile({ program: [
  'rim=ring(1.2,.24) | at(-1.5,2.4,.9) | spin(5s,z)',
  'tabs=box(.055,.31,.16) | paint(brass) | around(rim,8,z) | spin(5s,z)',
].join('\n') });
assert.ok(cog.ok, JSON.stringify(cog.issues));
assert.equal(cog.pieceCount,9);
const grille = edit({program:'vent=box(1.6,.55,.12)'},'vent | swap(fluting) | style(works)');
assert.ok(grille.ok, JSON.stringify(grille.issues));
assert.ok(compile(grille.design).pieceCount > 1);
const radio=await load('radio');
const pick=renderViews(radio,{views:['front'],picks:[[0.5,0.5]],image:false}).views[0];
assert.equal(pick.data,undefined);
assert.equal(pick.picks[0].mount.attach.to,'body');
assert.equal(pick.picks[0].mount.attach.face,'front');
const reference=JSON.parse(await readFile(new URL('./radio-reference.json',import.meta.url),'utf8'));
const matched=matchReference(radio,reference);
assert.ok(matched.proposal.score>matched.score);
const fittedRadio=revise(radio,matched.proposal.patch).design;
assert.deepEqual(fittedRadio,await load('radio-fitted'));
assert.deepEqual(matchReference(fittedRadio,reference).issues,[]);
const programs = JSON.parse(await readFile(new URL('./flash-programs.json',import.meta.url),'utf8'));
for (const [id,entry] of Object.entries(programs)) {
  const reproduced = repair(entry.source,entry.options);
  assert.ok(reproduced.ok,id);
  assert.deepEqual(reproduced.design,await load(id),id);
  const asset=exportGLB(reproduced.design);
  assert.ok(asset.ok,id);
  assert.deepEqual(asset.glb,await readFile(new URL('./examples/'+id+'.glb',import.meta.url)),id);
  assert.deepEqual(reproduced.changes.map(c=>c.piece),entry.changes,id);
}
const finished = decorate(await load('flash-quiosco'));
assert.deepEqual(finished.design,await load('flash-quiosco-psx'));
const close = renderViews(finished.design,{views:['front'],focus:['sign'],isolate:true,mask:true,width:128});
assert.deepEqual(close.views[0].visibility.filter(v=>v.pixels).map(v=>v.piece),['sign']);
const wheel = await load('mount-gap'), band = await load('stripe');
const before = structuredClone(wheel);
const warning = inspect(wheel).issues.find((issue)=>issue.code==='MOUNT_GAP');
assert.ok(warning);
assert.equal(repair(wheel,{gapTolerance:0.01}).changes.length,0);
const fitted = repair(wheel);
assert.deepEqual(fitted.pending,[]);
assert.deepEqual(wheel,before);
assert.equal(fitted.design.parts[2].attach.gap,0.02);
assert.equal(compile(fitted.design).joints[0].axis,'x');
const frames = sampleMotion(fitted.design,{times:[0,0.5]});
assert.equal(frames.pieces.length,3);
assert.notDeepEqual(frames.frames[0].matrices,frames.frames[1].matrices);
assert.ok(revise(wheel,[warning.patch]).ok);
assert.ok(inspect(band).issues.some((issue)=>issue.code==='BAND_EMBEDDED'));
const fixed = repair(band);
assert.equal(fixed.design.parts[1].shape,'band');
assert.equal(fixed.design.parts[1].name,band.parts[1].name);
assert.deepEqual(fixed.pending,[]);
const pictures = renderViews(fixed.design,{width:192,mask:true});
assert.ok(pictures.views.every((v)=>v.data.startsWith('iVBOR') && v.mask.startsWith('iVBOR')));
const sample = compile(await load('print'));
assert.ok(sample.materials.every((m)=>m.texture?.format==='indexed4'));
assert.equal(sample.joints[0].pivotFace,'left');
assert.equal(inspect({template:'unknown'}).issues[0].code,'UNKNOWN_TEMPLATE');
console.log('OK · Retrovisor v1 · '+index.templates.length+' templates · '+index.components.length+' components · '+pictures.views.length+' views');
