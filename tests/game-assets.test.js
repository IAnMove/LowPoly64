import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Matrix4, Vector3 } from 'three';
import { capabilities, compile, inspect, exportGLB, edit, revise, decorate } from '../object-api.js';
import { direction } from '../src/modules/agent/art-direction.js';
import { initialFinish, editableWorkshop } from '../src/modules/agent/direct-appearance.js';
import { directInstructions, prepareDirect } from '../src/modules/agent/deepseek-plan.js';
import { readDirectJSON } from '../src/modules/agent/direct-json.js';
import { assetExamples } from '../src/modules/objects/game-examples.js';
import { compileObject } from '../src/modules/objects/object-design.js';
import { compileWorkshop } from '../src/modules/objects/workshop.js';
import { printPixels } from '../src/modules/objects/print-art.js';
import { MAX_TRIANGLES } from '../src/modules/objects/object-schema.js';
import { DETAILS } from '../src/modules/objects/surface-detail.js';

const source = [
  'case=bevel(1.3,1,.76) | paint(#F79627) | material(paint) | detail(vents,5)',
  'trim=band(case,.28,.39) | material(metal)',
  'orb=sphere(.4) | on(case) | material(glass)',
].join('\n');
const design = finish => compileWorkshop('finish(' + finish + ')\n' + source);

test('console direction is independent from actor rig and world, with short, generic hints for a small model', () => {
  for (const [words, look] of [['PS2+','ps2plus'],['PlayStation 2 tardía','ps2plus'],['play station 3','ps3'],['PS-3','ps3']]) {
    const { art, era, human } = direction('actor','Una viajera ' + words);
    assert.deepEqual({art,era,human}, {art:look,era:'ps2',human:true});
    const instructions = directInstructions('object',false,'Farol '+words);
    assert.ok(instructions.includes('Local '+look));
    assert.match(instructions,/detail\(vents/);
    assert.doesNotMatch(instructions,/Kestrel|Lucerna|Aguja de mareas/);
    assert.ok(instructions.length < directInstructions('object',false,'Farol PS2').length + 500);
  }
  assert.equal(direction('object','Una lámpara PS3',null,{art:'ps2plus'}).art,'ps2plus');
  assert.equal(direction('actor','Un dragón PS3').human,false);
  assert.match(directInstructions('set',false,'Una plaza nevada PS3'),/world\.art "ps3"/);
  const queen=JSON.parse(readFileSync(new URL('../src/data/psx/flash-portraits.json',import.meta.url))).queen;
  const raw = readDirectJSON(queen.raw).value;
  const actor = prepareDirect('actor',raw).args;
  const {world, ...rest} = actor;
  const plan=prepareDirect('actor',{...rest,era:'PS3'});
  assert.equal(plan.args.era,'ps2');
  assert.equal(plan.args.world.art,'ps3');
  assert.deepEqual(plan.args.visage,actor.visage);
  assert.deepEqual(prepareDirect('actor',{...rest,era:'PS3',world:{art:'ps3'}}).args,plan.args);
  assert.throws(()=>prepareDirect('actor',{...rest,era:'ps3',world:{art:'ink'}}));
});

test('both game looks improve tessellation and paint while retaining a fitted rounded body and editable recipe', () => {
  const versions=['ps2','ps2+','ps3'].map(id=>compile(design(id)));
  const [base,painted,modern]=versions;
  assert.ok(versions.every(x=>x.ok && x.pieceCount===3));
  assert.equal(painted.design.finish,'ps2plus');
  assert.ok(base.triangles<painted.triangles && painted.triangles<modern.triangles);
  assert.deepEqual(painted.bounds,base.bounds);
  assert.deepEqual(modern.bounds,base.bounds);
  assert.ok(base.materials.every(m=>m.type==='Lambert'));
  assert.ok(painted.materials.every(m=>m.normalScale===0));
  const trim = modern.materials.find(m=>m.kind==='metal');
  assert.ok(trim.metalness>.5 && trim.normalScale>0);
  assert.equal(modern.materials.find(m=>m.kind==='glass').normalScale,0);
  for (const m of modern.materials) {
    assert.equal(m.texture.format,'indexed8');
    assert.ok(m.texture.palette.length>100 && m.texture.palette.length<=255);
    assert.ok(m.texture.rows.every(x=>x.length===m.texture.width*2));
    assert.ok(printPixels(m.texture).every((n,i)=>i%4!==3 || n===255));
  }
  const plan=initialFinish(prepareDirect('object',{name:'Case',program:source}),{override:'ps3'});
  const replay=compileWorkshop(editableWorkshop(plan.program,plan.design));
  assert.deepEqual(replay.parts,plan.design.parts);
  assert.equal(replay.finish,'ps3');
});

test('local ornament vocabulary is bounded, queryable, and does not change vertex positions', () => {
  const { parameters }=capabilities();
  assert.deepEqual(parameters.detail.pattern,DETAILS);
  assert.equal(parameters.gameAssets.exportGLB.game,true);
  const decorated=(d)=>'item=box(1,.8,.2) | material(metal) | detail('+d+')';
  for(const text of ['foreign,3','vents,0','wrap,1.5','panel,25','grip,#no','panel,4,https://invalid'])
    assert.throws(()=>compileWorkshop(decorated(text)));
  const parts=DETAILS.map((pattern,i)=>({
    name:'p'+i, shape:'box',size:[1,.8,.2],at:[i*1.1,0,0],material:'metal',color:'#376788',
    detail:{pattern,ink:'#EFA02C',count:5},
  }));
  const r=compile({name:'Swatches',finish:'ps3',parts});
  assert.equal(r.ok,true);
  assert.equal(r.materials.length,DETAILS.length);
  assert.ok(r.materials.every(m=>m.decorated && m.texture.palette.includes('#efa02c')));
  for(const piece of r.pieces) assert.deepEqual(piece.mesh.vertices,r.pieces[0].mesh.vertices);
  const bad=inspect({name:'Invalid',finish:'ps3',parts:[{...parts[0], detail:{pattern:'vents',count:25}}]});
  assert.equal(bad.ok,false);
  assert.ok(bad.issues.some(i=>i.path.endsWith('/detail/count') && i.code==='OUT_OF_RANGE'));
});

test('a single edit changes finish without modifying the source or covering an authored detail', () => {
  const part = {name:'vent', shape:'box', size:[1,.8,.2], material:'metal', detail:{pattern:'vents',count:4}};
  const base = {name:'Casing',parts:[part]};
  const modern=edit(base,{finish:'ps3'});
  assert.equal(modern.design.finish,'ps3');
  assert.equal(base.finish,undefined);
  assert.deepEqual(decorate(modern.design).changes,[]);
  const turned=edit(modern.design,{part:'vent',set:{detail:{count:7}}});
  assert.deepEqual(turned.design.parts[0].detail,{pattern:'vents',count:7});
  const painted=revise(turned.design,[{op:'replace',path:'/finish',value:'ps2plus'}]);
  assert.equal(painted.design.finish,'ps2plus');
  assert.equal(edit(painted.design,{finish:null}).design.finish,undefined);
  assert.equal(edit(base,{finish:'unknown'}).ok,false);
  assert.ok(capabilities({compact:true}).parameters.finish.includes('ps3'));
});

test('modern inset rims preserve a concave outline, interior holes and watertight winding', () => {
  const part = {name:'plate',shape:'extrude',size:[2,1.3,.15],
    outline:[[0,0],[1,0],[1,1],[.55,1],[.44,.8],[0,.92],[0,0]],
    holes:[[[.12,.12],[.36,.12],[.36,.54],[.12,.54]]]};
  const mesh = finish => compileObject({name:'Plate',finish,parts:[part]}).pieces[0].geometry;
  const old=mesh('ps2'), mid=mesh('ps2plus'), modern=mesh('ps3');
  assert.ok(modern.faces.length>mid.faces.length && mid.faces.length>old.faces.length);
  for (const {vertices,faces} of [mid,modern]) {
    const edges = new Map();
    for (const [a,b,c] of faces) {
      const [x,y,z]=[a,b,c].map(i=>new Vector3(...vertices[i]));
      assert.ok(y.sub(x).cross(z.sub(x)).length()>1e-10);
      for(const [u,v] of [[a,b],[b,c],[c,a]]) {
        const key=[Math.min(u,v),Math.max(u,v)].join('/');
        edges.set(key,(edges.get(key)??0)+(u<v?1:-1));
      }
    }
    assert.equal(edges.size,faces.length*3/2);
    assert.ok([...edges.values()].every(s=>s===0));
    for (const [k,d] of part.size.entries()) {
      assert.ok(Math.abs(Math.max(...vertices.map(p=>p[k]))-d/2)<1e-6);
      assert.ok(Math.abs(Math.min(...vertices.map(p=>p[k]))+d/2)<1e-6);
    }
  }
});

test('modern signs trace glyphs while preserving hand-authored pixel grids', () => {
  const recipe=compileWorkshop('label=box(1,.32,.01) | print(sign,PORT)\nstripe=box(.2,.2,.1) | on(label) | mosaic(0110,1001,0110)');
  const textures=finish=>compile({...recipe,finish}).materials.map(m=>m.texture);
  const a=textures('psx'),b=textures('ps3');
  assert.equal(b[0].filter,'linear');
  assert.ok(b[0].width>a[0].width);
  assert.ok(b[0].rows.some(row=>/[a-f]/.test(row)));
  assert.deepEqual(a[1],b[1]);
});

test('dense arrays back off curve resolution without dropping any copies or lifting the hard limit',()=>{
  const array=count=>inspect({name:'Rows',finish:'ps3', parts:[{
    name:'bead',shape:'sphere',size:[.2,.2,.2],
    repeat:{count,rows:count,step:[.4,0,0],rowStep:[0,0,.4]},
  }]});
  const high = array(5), middle = array(9), low = array(13);
  for (const [n,row] of [[5,high],[9,middle],[13,low]]) {
    assert.equal(row.pieceCount, n*n);
    assert.ok(row.triangles<=MAX_TRIANGLES);
    assert.equal(row.withinBudget,true);
  }
  assert.ok(middle.triangles/81<high.triangles/25 && low.triangles/169<middle.triangles/81);
  assert.equal(array(16).ok,false);
});

function glbInfo(result) {
  assert.equal(result.ok,true,JSON.stringify(result.issues?.slice(0,1)));
  const { glb } = result, end=20+glb.readUInt32LE(12);
  const doc = JSON.parse(glb.toString('utf8',20,end));
  function stream(i) {
    const attr=doc.accessors[i], view=doc.bufferViews[attr.bufferView];
    const start=glb.byteOffset+end+8+(view.byteOffset??0);
    const Type = ({5123:Uint16Array,5125:Uint32Array,5126:Float32Array})[attr.componentType];
    return new Type(glb.buffer,start,view.byteLength/Type.BYTES_PER_ELEMENT);
  }
  return {doc,stream};
}

test('aligned game mesh axes have exact zero coordinates after a quarter turn',()=>{
  const wheel=compileWorkshop('finish(ps3)\nwheel=cylinder(.62,.26) | rotate(0,0,90)');
  const {doc,stream}=glbInfo(exportGLB(wheel,{game:true,lod:2}));
  const index=doc.meshes[0].primitives[0].attributes.POSITION;
  const coordinates=stream(index);
  assert.ok(coordinates.some(c=>c===0));
  assert.ok(coordinates.every(c=>c===0||Math.abs(c)>=1e-12));
  assert.equal(doc.accessors[index].min[1],0);
});

test('the game GLB packs by motion and preserves transformed triangle positions, pivots, colors and origin',()=>{
  const program=[
    'finish(ps3)',
    'frame=bevel(2,.6,.35) | rotate(0,15,0) | paint(#268280) | material(metal) | detail(panel)',
    'fans=cylinder(.47,.21) | rotate(90,0,0) | at(.68,0,.24) | mirror(x) | spin(2s,z,each) | material(paint)',
    'lamp=box(.2,.2,.1) | front(frame) | material(light)',
  ].join('\n');
  const recipe = {...compileWorkshop(program), origin:[.32,.81,-.134]};
  const model=compile(recipe);
  const file=exportGLB(recipe,{game:true});
  const {doc,stream}=glbInfo(file);
  assert.deepEqual(file.glb,exportGLB(structuredClone(recipe),{game:true}).glb);
  assert.deepEqual([file.stats.batches,file.stats.pieces,file.stats.joints,file.stats.materials],[3,4,2,1]);
  assert.equal(doc.animations[0].channels.length,2);
  assert.ok(doc.images.every(i=>i.bufferView>=0 && !('uri' in i)));
  assert.equal(doc.images.length,4);
  const mat=doc.materials[0];
  assert.ok(mat.normalTexture && mat.emissiveTexture && mat.occlusionTexture);
  assert.deepEqual(mat.occlusionTexture,mat.pbrMetallicRoughness.metallicRoughnessTexture);
  const ids = [], expected = new Vector3(), actual = new Vector3();
  function visit(index,parent) {
    const node=doc.nodes[index];
    const origin=parent.clone().add(new Vector3(...(node.translation??[0,0,0])));
    for(const child of node.children??[])visit(child,origin);
    if(node.mesh===undefined)return;
    const {attributes:a,indices}=doc.meshes[node.mesh].primitives[0];
    const pos=stream(a.POSITION), faces=stream(indices), normals=stream(a.NORMAL), tangent=stream(a.TANGENT);
    assert.ok(stream(a.TEXCOORD_0).every(v=>v>=0 && v<=1));
    for(let i=0;i<pos.length/3;i++) {
      const n=actual.fromArray(normals,3*i),t=expected.fromArray(tangent,4*i);
      assert.ok(Math.abs(n.length()-1)<1e-5 && Math.abs(t.length()-1)<1e-5);
      assert.ok(Math.abs(n.dot(t))<1e-5 && Math.abs(tangent[i*4+3])===1);
    }
    for(const range of node.extras.retrovisor_parts) {
      ids.push(range.id);
      const piece=model.pieces.find(p=>p.id===range.id);
      assert.equal(range.triangles,piece.triangles);
      const matrix=new Matrix4().fromArray(piece.transform.matrix);
      for(const [j,vertex] of piece.mesh.triangles.flat().entries()) {
        expected.fromArray(piece.mesh.vertices[vertex]).applyMatrix4(matrix);
        actual.fromArray(pos,faces[3*range.firstTriangle+j]*3).add(origin);
        assert.ok(actual.distanceTo(expected)<1e-5);
      }
    }
  }
  for(const node of doc.scenes[0].nodes)visit(node,new Vector3());
  assert.deepEqual(ids.sort(),model.pieces.map(p=>p.id).sort());
  const editable=glbInfo(exportGLB(recipe)).doc;
  assert.equal(editable.nodes.filter(n=>n.mesh!==undefined).length,4);
  for(const {primitives:[p]} of editable.meshes) if(editable.materials[p.material].normalTexture)
    assert.ok(Number.isInteger(p.attributes.TANGENT));
  const still=exportGLB({...recipe,finish:'ps2plus'},{game:true,animation:false});
  assert.equal(still.stats.animations,0);
  assert.equal(still.stats.joints,2);
  assert.equal(glbInfo(still).doc.materials[0].normalTexture,undefined);
  assert.equal(exportGLB({...recipe,finish:'ps2'},{game:true}).issues[0].code,'INVALID_OPTION');
  assert.equal(exportGLB(recipe,{game:'yes'}).issues[0].code,'INVALID_OPTION');
});

test('authored examples compile through the public workshop with no model repairs or custom primitives',()=>{
  for (const {name,program} of Object.values(assetExamples)) {
    const changes=[];
    const plan=prepareDirect('object',{name,program},changes);
    assert.deepEqual(changes,[]);
    const stats=inspect(plan.design);
    assert.ok(stats.ok && stats.withinBudget && stats.pieceCount>10, name);
    assert.deepEqual(stats.issues,[]);
    assert.deepEqual(plan.design.parts,compileWorkshop(program).parts);
  }
});

test('game LODs keep master pivots, tracks and names as the curves and atlas shrink',()=>{
  const {name,program}=assetExamples.kestrel;
  const source={name,program};
  const files=[0,1,2].map(lod=>exportGLB(source,{game:true,lod}));
  const [base,mid,far]=files;
  assert.ok(files.every(f=>f.ok));
  assert.deepEqual(files.map(f=>f.stats.atlas),[2048,1024,512]);
  assert.ok(base.stats.triangles > mid.stats.triangles && mid.stats.triangles > far.stats.triangles);
  assert.ok(base.stats.bytes > mid.stats.bytes && mid.stats.bytes > far.stats.bytes);
  const original=glbInfo(base);
  const controls=doc=>doc.nodes.filter(n=>n.extras?.retrovisor_role);
  const ids=doc=>doc.nodes.flatMap(n=>n.extras?.retrovisor_parts?.map(part=>part.id)??[]);
  for (const [lod,file] of files.entries()) {
    const {doc,stream}=glbInfo(file);
    if(lod) assert.equal(file.stats.lod,lod);
    assert.deepEqual(controls(doc),controls(original.doc));
    assert.deepEqual(ids(doc),ids(original.doc));
    assert.deepEqual(doc.animations,original.doc.animations);
    for(const sampler of doc.animations[0].samplers) for(const key of ['input','output']) {
      assert.deepEqual(stream(sampler[key]),original.stream(sampler[key]));
    }
    const parts=doc.nodes.flatMap(n=>n.extras?.retrovisor_parts??[]);
    assert.equal(parts.reduce((n,p)=>p.triangles+n,0),file.stats.triangles);
    assert.equal(doc.meshes.reduce((n,m)=>n+stream(m.primitives[0].indices).length/3,0),file.stats.triangles);
    assert.equal(doc.materials.length,1);
    assert.ok(doc.materials[0].normalTexture && doc.materials[0].emissiveTexture);
    for(const {primitives:[{attributes:a}]} of doc.meshes) {
      assert.ok(stream(a.TEXCOORD_0).every(x=>Number.isFinite(x) && x>=0 && x<=1));
      assert.ok(stream(a.TANGENT).every(Number.isFinite));
    }
  }
});

test('reject invalid game quality options and keep still meshes for recipes without analytic curves',()=>{
  const design={program:'finish(ps2plus)\nsign=box(.7,.5,.1) | print(sign,STOP)'};
  const source=compile(design);
  const far=exportGLB(design,{game:true,lod:2,animation:false});
  assert.equal(far.stats.triangles,source.triangles);
  assert.equal(far.stats.pieces,source.pieceCount);
  assert.equal(far.stats.materials,1);
  assert.ok(far.stats.atlas<=512);
  for(const options of [{lod:1},{game:true,lod:-1},{game:true,lod:1.5},{game:true,lod:3},{game:true,lod:'1'}]) {
    const result=exportGLB(design,options);
    assert.equal(result.issues[0].code,'INVALID_OPTION');
  }
});
