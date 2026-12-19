import test from 'node:test';
import { readFileSync } from 'node:fs';
import { mkdir, mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { draw, drawingGuide } from '../object-api.js';
import assert from 'node:assert/strict';
import { Box3, Vector3 } from 'three';
import { prepareDirect, directInstructions } from '../src/modules/agent/deepseek-plan.js';
import { initialFinish, editableWorkshop } from '../src/modules/agent/direct-appearance.js';
import { reviewSource, reviewText, revisedInput, reviewInstructions } from '../src/modules/agent/direct-review.js';
import { checkDrawingCopies } from '../src/modules/agent/drawing-pairs.js';
import { drawingPreview } from '../src/modules/objects/drawing-preview.js';
import { drawingProgram } from '../src/modules/objects/free-drawing.js';
import { withObject } from '../src/modules/objects/object-report.js';
import { buildObjectGLB } from '../src/modules/objects/object-glb.js';
import { compileWorkshop } from '../src/modules/objects/workshop.js';
import { refineDrawingSections } from '../src/modules/objects/asset-geometry.js';
import { printFor } from '../src/modules/objects/print-map.js';
import { extrude } from '../src/modules/objects/object-forms.js';
import { sweep } from '../src/modules/objects/object-sweep.js';
import { assignment, digest } from '../scripts/benchmark/request.mjs';
import { suite, benchmarkVersion } from '../src/modules/agent/benchmark.js';
import { inspectResponse, loadSeries, checkComparison } from '../scripts/benchmark/series.mjs';

const solid = 'form #316961 Y 0,0,0,22,18 4,12,2,28,15 1,19,1,16,14';
const accent = 'accent* #EED08A path 7,7,0,3 12,13,3,2 14,18,4,1';
const drawing = (...draw) => ({ name:'Abstracción', draw });
const free = (source,profile='object',edits=[]) => prepareDirect(profile,source,edits,{free:true});
const close = (u,v,epsilon=1e-6) => {
  assert.equal(u.length,v.length);
  u.forEach((v1,i)=>assert.ok(Math.abs(v1-v[i])<=epsilon, u+' vs '+v));
};

test('draw guide has no examples of assets, template IDs or prompt-dependent construction', () => {
  for (const profile of ['actor','object','set']) {
    const item={profile,brief:'Una princesa en el puerto',art:'ps2plus'};
    const job=assignment(item,'off','draw');
    const system=job.payload.messages[0].content;
    assert.equal(system,directInstructions(profile,false,'Un faro en el hielo',undefined,{free:true,art:item.art}));
    assert.equal(job.hash,digest(JSON.stringify(job.payload)));
    assert.match(system,/"draw"/);
    assert.doesNotMatch(system,/\b(portrait|design_actor|compose_set|template|component|use|world)\(/i);
    assert.ok(system.length < 2600);
    assert.equal(job.payload.messages[1].content,item.brief);
    const plan=free(drawing(solid,accent),profile);
    assert.equal(plan.design.paintMode,'palette');
    assert.equal(plan.design.parts.length,2);
    assert.deepEqual(plan.design.parts.map(p=>p.shape),['loft','sweep']);
    assert.ok(!plan.command && !plan.design.modules && !plan.design.parts.some(p=>p.use));
    assert.deepEqual(plan.free.input.draw,[solid,accent]);
    assert.equal(plan.free.mirrors,1);
    assert.equal(plan.free.points,6);
  }
  assert.throws(()=>assignment({},'off','foo'));
});

test('draw mode cannot fall back to the catalogue, even during benchmark or repair', () => {
  for(const name of ['actor','set','object']) {
    for(const input of [{name:'Test', program:['a=sphere(.4)']},{name:'A',parts:[{name:'s',use:'wheel'}]},
       {command:'compose_set',args:{}},{command:'design_actor',args:{}},{...drawing(solid),template:'anything'}]) {
      assert.throws(()=>free(input,name));
      const {attempt,preview}=inspectResponse({profile:name,free:true},{content:JSON.stringify(input)});
      assert.equal(attempt.ok,false);
      assert.equal(preview,undefined);
    }
  }
  const bad=[
    'obj #000000 portrait 2,3,5', 'obj #000000 use 1,2,3', 'obj #000000 ball 1,2,3 4| at(0,0,0)',
    'obj #000000 ball 1,2,3 5 | row 100,0,0,0', 'obj #000000 ball 1,2,3 1 | row 17,3,0,0',
    'obj #000000 box 0,0,0 1,1,1 | row 4,2,0,0 | orbit 4,y,obj', 'obj #000000 ball 1,2,3 -5',
    'obj #000000 dot@missing 0,0 6,5', 'obj http://example.invalid box 0,0,0 1,2,3',
    'obj #FFFF00 path 0,0,0,3 0,0,0,1','obj #999999 Y 0,1,0,10,5 1,1,0,2,2',
    'obj #111111 path 1,1,1,NaN 2,2,2,4','obj #FF0000 ball 0,0,0 5001',solid+' '.repeat(512),
  ];
  for(const line of bad) assert.throws(()=>free(drawing(line)),undefined,line);
  assert.throws(()=>free(drawing(...Array(97).fill(solid))));
  assert.throws(()=>free(drawing(...Array.from({length:16},(_,i)=>'p'+i+' #888888 box 1,'+i+',0 1,1,1 | row 16,3,0,0'))));
  assert.throws(()=>free({name:'Unsafe',draw:[solid],get palette(){throw Error('getter executed');}}),
    e=>!e.message.includes('getter executed'));
});

test('slices keep displaced centres, section dimensions and depth orientation in centimetres', () => {
  const {program}=drawingProgram(drawing(
    'a #123456 B 0,0,0,4,10 10,5,8,7,10 1,10,4,12,10',
    'b #365B60 Z 0,10,0,4,5 12,20,20,10,8'));
  const [a,b]=compileWorkshop(program).parts;
  assert.equal(a.boxiness,1);
  close(a.size,[.185,.1,.18]);
  close(a.at,[.0425,.05,.04]);
  close(b.at,[.075,.1575,.1]);
  close(b.size,[.19,.2,.165]);
  close(b.rotation,[90,0,0]);
  for(const [part,expected] of [[a,[[0,0,0],[.1,.05,.08],[.01,.1,.04]]],[b,[[0,.1,0],[.12,.2,.2]]]]){
    const [w,h,d]=part.size;
    for(const [i,[t,,,dx,dz]] of part.sections.entries()){
      const point=new Vector3(w*dx,h*(t-.5),d*dz);
      if(part===b)point.applyAxisAngle(new Vector3(1,0,0),Math.PI/2);
      close(point.add(new Vector3(...part.at)).toArray(),expected[i]);
    }
  }
});

function assertClosed(vertices,faces){
  const points=vertices.map(v=>new Vector3(...v));
  assert.ok(vertices.flat().every(Number.isFinite));
  const edges=new Set();
  let volume=0;
  for(const face of faces){
    assert.equal(face.length,3);
    for(const [i,a] of face.entries()){
      const edge=a+','+face[(i+1)%3];
      assert.ok(!edges.has(edge));
      edges.add(edge);
    }
    const [a,b,c]=face.map(i=>points[i]);
    const normal=new Vector3().crossVectors(b.clone().sub(a),c.clone().sub(a));
    assert.ok(normal.lengthSq()>1e-20);
    volume+=a.dot(normal)/6;
  }
  assert.ok(volume>0);
  for(const edge of edges)assert.ok(edges.has(edge.split(',').reverse().join(',')));
  return points;
}

test('curved strokes are finite, closed and outward facing through twists and sharp returns', () => {
  const invalid=(_,why)=>assert.fail(why);
  for(const {path,brush} of [
    {path:[[0,0,0,.2],[0,1,0,.2]],brush:{depths:[.04,.04]}},
    {path:[[0,0,0,.2],[0,0,1,.1],[.3,.8,1,.04],[.7,1.3,1,.01]],brush:{}},
    {path:[[0,0,0,.2],[0,1,.7,.1],[0,0,0,.08]],brush:{plane:'yz',depths:[.04,.08,.04]}},
    {path:[[0,0,0,.1],[.8,0,.7,.2],[1,1,1,.01]],brush:{plane:'xz',depths:[.05,.08,.01]}},
  ]){
    const {geometry:{vertices,faces}}=sweep(path,'/path',invalid,undefined,10,brush);
    const points=assertClosed(vertices,faces);
    if(path.length===2)close(new Box3().setFromPoints(points).getSize(new Vector3()).toArray(),[.2,1.04,.04]);
  }
  assert.throws(()=>sweep([[0,0,0,.2],[1,0,0,.1]],'/path',invalid,undefined,8,{depths:[.2]}));
});

test('geometry-only repairs are declared and leave the input untouched', () => {
  const source=drawing(
    'mass #642348 Z 0,1,1,8,7 1,4,0,9,6 1,9,1,6,9',
    'mark #EEDDFF ball* 5,4,4,3',
    'r* #ABEF42 box 6,3,4 3,3,3 | row 2,-12,0,0',
    'mark #ED4532 box 0,5,0 1,2,3 | row 0,0,0,0',
    'layer #126897 B 0,1,-1,22,3,12 0,4,-1,18,3,10',
    'layer_2 #DE5432 ball 4,6,1 7',
    'tile #EEEEEE xy 1,3 0,0 6,6 6,0 0,6 0,0',
  );
  const copy=structuredClone(source), edits=[];
  const plan=free(source,'set',edits);
  assert.deepEqual(source,copy);
  assert.deepEqual(plan.free.input,copy);
  assert.equal(plan.free.strokes,7);
  assert.equal(plan.free.rows,8);
  assert.deepEqual(plan.design.parts.map(p=>p.name),['mass','mark','r','mark_2','layer','layer_3','layer_2','tile']);
  assert.equal(plan.design.parts[2].mirror,undefined);
  assert.equal(plan.design.parts[2].repeat.count,2);
  assert.equal(plan.design.parts[0].rotation,undefined);
  assert.equal(plan.design.parts[1].mirror,'x');
  assert.equal(plan.design.parts[7].outline.length,4);
  for(const re of [/Eje de secciones/,/reflejo/i,/Nombre repetido/,/Diámetro/,/Cruce/,/volúmenes independientes/])
    assert.match(edits.join(' '),re);
  const tokens=free(drawing('a','#5362C1','box','0,0,0','8,8,8','b','#EEEEDD','ball','3,0,0','4'),'set');
  assert.equal(tokens.free.strokes,2);
  assert.equal(tokens.design.parts.length,2);
});

test('attachments cast against authored meshes, including near the edge of a curved surface', () => {
  const plan=free({name:'Relieves',palette:{t:'#166267 paint',g:'#FCDB67 metal'},
    draw:['f t ball 0,16,0 32,32,28','u* g dot@f 83,79 4,3,2','d g line@f 2 -85,-63 0,-50 85,-63']},'set');
  assert.equal(plan.design.parts[1].attach.nearest,true);
  assert.equal(plan.design.parts[2].trace,true);
  assert.equal(plan.design.parts[1].material,'metal');
  assert.equal(plan.design.parts[2].on,'f');
  const actual=withObject(plan.design,'inspect',({rows,group})=>({
    pieces:group.children.length, left:rows[1].boxes[1].getCenter(new Vector3()).toArray(),
    right:rows[1].boxes[0].getCenter(new Vector3()).toArray(),
  }));
  assert.equal(actual.pieces,4);
  close(actual.left,[-actual.right[0],...actual.right.slice(1)]);
  assert.ok(actual.right[0]>0 && actual.right[1]>.16);
  assert.deepEqual(compileWorkshop(plan.program).parts,plan.design.parts);
});

test('contact moves a close pair together, never moves its base or a deliberately separate set', () => {
  const source=drawing('body #123456 box 0,25,0 60,50,24','cap* #FA23F6 ball 37,25,0 10,10,10');
  const plan=free(source);
  assert.equal(plan.free.contacts.length,1);
  assert.equal(plan.free.contacts[0].piece,'cap');
  assert.equal(plan.free.contacts[0].centimeters,2);
  assert.deepEqual(plan.design.parts[0],plan.original.parts[0]);
  assert.equal(plan.original.parts[1].at[0],.37);
  assert.ok(plan.design.parts[1].at[0]<.35);
  const islands=design=>withObject(design,'drawing',ctx=>ctx.report.islands.length);
  assert.equal(islands(plan.original),3);
  assert.equal(islands(plan.design),1);
  const set=free(source,'set');
  assert.deepEqual(set.design.parts,plan.original.parts);
  assert.equal(set.free.contacts.length,0);
  assert.equal(free(drawing(source.draw[0],'far #FABB66 ball 95,25,0 9')).free.contacts.length,0);
  const compiled=compileWorkshop(editableWorkshop(plan.program,plan.design));
  assert.deepEqual(compiled.parts,plan.design.parts);
  assert.deepEqual(compiled.origin,plan.design.origin);
  assert.equal(compiled.paintMode,'palette');
});

test('changing subject and IDs cannot change geometry, colour or the painted texture', () => {
  const render=(name,id,other)=>{
    const plan=initialFinish(free({name,draw:[solid.replace('form',id),accent.replace('accent',other)]},'set'),{override:'ps2'});
    return withObject(plan.design,'compile',({group})=>group.children.map(node=>{
      const mesh=node.children[0];
      const image=printFor(mesh)?.image;
      assert.ok(image?.rows?.length);
      return digest(JSON.stringify([mesh.geometry.attributes.position.array,node.matrixWorld.elements,mesh.material.color,image]));
    }));
  };
  const neutral=render('uno','a','b');
  assert.equal(neutral.length,3);
  assert.deepEqual(render('Knight','head','eyes'),neutral);
  assert.deepEqual(render('Plane','wheel','wing'),neutral);
});

test('edited strokes retain IDs and all knots through Workshop, save, reopen and GLB export', () => {
  const source=drawing(solid,accent,'curl #B4AE97 ribbonxz 1,5,3,4,2 9,5,10,8,3 17,10,5,2,1');
  const plan=free(source,'set');
  const base=reviewSource(plan);
  assert.match(reviewInstructions('set',base),/"edits"/);
  const changed='accent* #EED08A path 7,7,0,3 14,13,3,3 15,21,4,1';
  const edits=[];
  const next=revisedInput(base,{edits:[changed,'add #457122 ball 0,16,4 3,3,3']},edits,true);
  assert.deepEqual(next.draw,[solid,changed,source.draw[2],'add #457122 ball 0,16,4 3,3,3']);
  assert.deepEqual(reviewSource(plan),source);
  assert.ok(edits.length);
  assert.throws(()=>revisedInput(base,{remove:['form']},[],true));
  assert.throws(()=>revisedInput(base,{edits:[changed,changed]}));
  assert.throws(()=>revisedInput(base,{edits:[changed],command:'compose_set'}));
  const result=initialFinish(free(next,'set'),{override:'ps2plus'});
  const json=JSON.parse(JSON.stringify(result.design));
  const program=editableWorkshop(result.program,json);
  const replay={...compileWorkshop(program),name:next.name};
  assert.deepEqual(replay.parts,json.parts);
  assert.equal(replay.parts[2].brush.plane,'xz');
  assert.deepEqual(replay.parts[2].brush.depths,[.02,.03,.01]);
  const glb=design=>{const out=buildObjectGLB(design,{game:true});assert.ok(out.ok);return Buffer.from(out.glb);};
  assert.ok(glb(json).equals(glb(replay)));
});
test('a hidden drawing stroke can be located with its occluder, without moving or repainting anything', () => {
  const request=drawing('inside #F7C05A box 0,25,0 12,12,4','outside #4B7065 box 0,25,0 50,50,24');
  const plan=free(request,'set');
  const snap=structuredClone(plan.design);
  assert.deepEqual(plan.free.visibility.frontCover,[{piece:'inside',by:'outside',percent:100,behindCm:10}]);
  const packet=JSON.parse(reviewText({plan,source:reviewSource(plan)},''));
  assert.deepEqual(packet.frontCover.rows,[['inside','outside',100,10]]);
  const buffer=drawingPreview(plan.design,'front');
  const pixels=new Uint8ClampedArray(buffer.side**2*4);
  buffer.paint(pixels);
  const ordinary=pixels.slice();
  const report=buffer.locate(pixels,0);
  assert.equal(report.visible,0);
  assert.equal(report.blocker,1);
  assert.ok(report.area>300);
  assert.equal(buffer.pick(128,128),1);
  const centre=4*(128*buffer.side+128);
  assert.ok(pixels[centre]>pixels[centre+1]);
  const main=buffer.locate(pixels,1);
  assert.equal(main.visible,main.area);
  assert.equal(main.blocker,undefined);
  buffer.paint(pixels);
  assert.deepEqual(pixels,ordinary);
  assert.deepEqual(plan.design,snap);
  assert.deepEqual(free(drawing(...request.draw.slice().reverse()),'set').free.visibility.frontCover,
    plan.free.visibility.frontCover);
});
test('front relief recovers a buried colour, without touching the supporting piece', () => {
  const request=drawing('solid #4B7065 box 0,25,0 50,50,24','pin* #F7C05A ball 10,30,7 6,6,6');
  const untouched=free(request,'set');
  assert.equal(untouched.free.visibility.views,8);
  assert.deepEqual(untouched.free.visibility.hidden,['pin']);
  assert.deepEqual(untouched.free.reveals,[]);
  const plan=prepareDirect('actor',request,[],{free:true,art:'ps2plus'});
  assert.deepEqual(plan.free.priorVisibility.hidden,['pin']);
  assert.deepEqual(plan.free.visibility.hidden,[]);
  assert.equal(plan.free.reveals.length,1);
  assert.equal(plan.free.reveals[0].piece,'pin');
  assert.equal(plan.free.reveals[0].related,'solid');
  assert.equal(plan.original.parts[1].at[2],.07);
  assert.ok(plan.design.parts[1].at[2]>.09&&plan.design.parts[1].at[2]<.15);
  assert.deepEqual(plan.original.parts[0],plan.design.parts[0]);
  assert.deepEqual(compileWorkshop(editableWorkshop(plan.program,plan.design)).parts,plan.design.parts);
  assert.deepEqual(free(drawing(request.draw[0],request.draw[1].replace('#F7C05A','#4B7065'))).free.reveals,[]);
  assert.deepEqual(free(drawing(request.draw[0],request.draw[1].replace('30,7','30,-9'))).free.reveals,[]);
});

test('a reviewer can change the second of two identically labelled strokes', () => {
  const request=drawing(solid,'form #DD32B5 ball 3,12,10 5');
  const plan=free(request,'set');
  const source=reviewSource(plan);
  assert.equal(plan.free.input.draw[1],request.draw[1]);
  assert.equal(source.draw[1],'form_2 #DD32B5 ball 3,12,10 5');
  assert.deepEqual(free(source,'set').design,plan.design);
  const updated=revisedInput(source,{edits:['form_2 #FF4455 ball 3,12,10 7']});
  assert.equal(updated.draw[0],solid);
  assert.equal(free(updated,'set').design.parts[1].size[2],.07);
  assert.throws(()=>revisedInput(source,drawing(solid),[],true));
});

test('illustrated sections preserve the sculpted outline, ring count limit and every original stop', () => {
  const rows=[[-2,1.3,1,.1],[-1,.6,1.8,.15],[-.2,1,1.6,.03],[0,2,2,.8],[1,1.3,1.1,.7],[2,.45,.8,1]]
    .map(([y,radiusX,radiusZ,offsetX])=>({y,radiusX,radiusZ,offsetX,offsetZ:-offsetX}));
  const smooth=refineDrawingSections(rows);
  assert.equal(smooth.length,8);
  assert.deepEqual(rows,smooth.filter(r=>rows.includes(r)));
  const bounds=list=>['X','Z'].flatMap(a=>[-1,1].map(s=>Math.max(...list.map(p=>s*p['offset'+a]+p['radius'+a]))));
  close(bounds(smooth),bounds(rows));
  for (const [i,row] of smooth.entries()) {
    assert.ok(!i || smooth[i-1].y<row.y);
    assert.ok(row.radiusX>0&&row.radiusZ>0);
  }
  assert.equal(refineDrawingSections(smooth),smooth);
});
test('depth first requires consistent evidence across profiles and stays editable after normalization', () => {
  const shape='a #FFCC44 Z -42,10,0,9,10 1,11,0,15,12 48,10,0,4,8';
  const narrow='b #AA5522 Z -22,14,2,11,2 2,15,2,14,4 24,13,2,12,3';
  assert.throws(()=>free(drawing(shape)));
  assert.throws(()=>free(drawing(shape,narrow,'c #123456 Z 0,10,-10,10,8 0,10,10,16,6')));
  const plan=free(drawing(shape,narrow),'set');
  assert.equal(plan.design.parts[0].size[1],.9);
  assert.match(plan.free.edits.join(' '),/Z,Y,X/);
  assert.deepEqual(free(reviewSource(plan),'set').design,plan.design);
});

test('each technique has the same instructions in the editor and CLI and supplies no finished design', () => {
  for(const [guide,technique,syntax] of [['draw','sections','oval slices'],['draw-curves','curves','multi-point ribbons'],['draw-relief','relief','dot@part'],['draw-contour','contour','pad z,depth'],['draw-anchors','anchors','@point,diameter'],['draw-paint','paint','| border']]){
    for(const profile of ['actor','object','set']){
      const item={id:'a',profile,brief:'Una idea inédita',art:'ps2plus'};
      const text=assignment(item,'low',guide).payload.messages[0].content;
      assert.equal(text,directInstructions(profile,false,item.brief,undefined,{art:item.art,free:true,technique}));
      assert.ok(text.includes(syntax));
      assert.ok(!text.includes(item.brief));
      assert.doesNotMatch(text,/ground both feet|towering focal point|route up|one striking high/i);
      assert.doesNotMatch(text,/\b(?:use|build|portrait|template|component|design_actor|compose_set)\(/i);
    }
  }
});
test('the public draw API replays the editor without importing a browser or changing the authored drawing',()=>{
  const input=drawing('base #123456 box 0,25,0 60,50,24','cap* #FA23F6 ball 37,25,0 10,10,10');
  const copy=structuredClone(input);
  const compiled=draw(input);
  assert.equal(compiled.ok,true,JSON.stringify(compiled.issues));
  assert.deepEqual(input,copy);
  assert.equal(compiled.operation,'draw');
  assert.equal(compiled.version,1);
  const plan=prepareDirect('object',input,[],{free:true,art:'ps2plus'});
  assert.deepEqual(compiled.design,plan.design);
  assert.deepEqual(compiled.drawing.contacts,plan.free.contacts);
  assert.equal(compiled.drawing.contacts.length,1);
  assert.deepEqual(compiled.drawing.visibility,plan.free.visibility);
  assert.deepEqual(compileWorkshop(compiled.program).parts,compiled.design.parts);
  assert.deepEqual(draw(input,{adjust:false}).design,compiled.original);
  assert.deepEqual(draw(input,{profile:'set'}).design,compiled.original);
  assert.deepEqual(draw(input),compiled);
  assert.equal(drawingGuide('actor','ps2plus','curves'),directInstructions('actor',false,'',null,{free:true,art:'ps2plus',technique:'curves'}));
});

test('headless draw errors are JSON and never route to another compiler or a getter',()=>{
  for(const [input,option,path] of [
    [drawing('thing #00FF88 portrait 0,1,2'),{},'/draw/0'],
    [{name:'test',program:'use(npc)'},{},'/draw'],
    [drawing(solid),{adjust:'yes'},'/options/adjust'],
    [drawing(solid),{profile:'template'},'/options/profile'],
    [drawing(solid),{finish:'x'},'/options/finish'],
    [{name:'Unsafe',draw:[solid],get palette(){throw Error('getter executed');}}, {},'/'],
  ]){
    const res=draw(input,option);
    assert.equal(res.ok,false);
    assert.ok(res.issues[0].code);
    assert.equal(res.issues[0].path,path);
    assert.equal(res.operation,'draw');
    assert.deepEqual(JSON.parse(JSON.stringify(res)),res);
  }
  const cycle=drawing(solid);cycle.draw.push(cycle);
  assert.equal(draw(cycle).issues[0].code,'REFERENCE_CYCLE');
});

test('the documented free drawing compiles identically in all three modes',()=>{
  const md=readFileSync(new URL('../docs/dibujo-libre.md',import.meta.url),'utf8');
  const source=JSON.parse(md.split('```json')[1].split('```')[0]);
  for(const profile of ['object','actor','set']){
    const result=draw(source,{profile});
    assert.equal(result.ok,true,JSON.stringify(result.issues));
    assert.deepEqual(result.design,prepareDirect(profile,source,[],{free:true,art:'ps2plus'}).design);
    assert.equal(result.drawing.strokes,5);
    assert.equal(result.pieceCount,6);
    assert.deepEqual(compileWorkshop(result.program).parts,result.design.parts);
    assert.equal(result.drawing.edits.length,0);
  }
});
test('the part inspector picks authored rows and never changes meshes, including merged strokes and copies',()=>{
  const input=drawing('volume #CC2040 box 0,10,0 30,30,30','tip* #377780 ball 10,10,20 10','copy #377780 ball 10,10,20 10');
  const plan=free(input,'set');
  assert.deepEqual(plan.free.sourceRows,[[0],[1,2]]);
  const snapshot=structuredClone(plan.design);
  const buffer=drawingPreview(plan.design,'front');
  const a=buffer.side;
  const pixels=new Uint8ClampedArray(a*a*4);
  buffer.paint(pixels,1);
  assert.equal(buffer.pick(a/2,a/2),0);
  assert.ok(pixels[4*(128*a+128)]>128);
  assert.equal(buffer.pick(-2,0),-1);
  buffer.paint(pixels,2,true);
  assert.equal(buffer.pick(a/2,a/2),-1);
  assert.equal(buffer.pick(48,128),1);
  assert.equal(buffer.pick(208,128),1);
  buffer.paint(pixels);
  assert.equal(buffer.pick(208,128),1);
  assert.equal(buffer.pick(128,128),0);
  assert.ok(drawingPreview(plan.design,'side'));
  assert.ok(drawingPreview(plan.design));
  assert.deepEqual(plan.design,snapshot);
  const split=drawingProgram(drawing('p #986235 Y 0,10,0,20,20,20 0,30,0,20,10,20'));
  assert.deepEqual(split.free.sourceRows,[[0],[0]]);
});
test('inflating a plane preserves its silhouette, winding, openings, requested thickness and symmetry',()=>{
  const sizes=[.72,.59,.22];
  for(const [outline,holes] of [
    [[[0,0],[1,0],[.5,1]],[]],
    [[[0,0],[4,0],[4,5],[2,1.3],[0,5]],[]],
    [[[0,0],[.3,.01],[1,1],[.4,.84]],[]],
    [[[-2,-1],[2,-1],[2,1],[-2,1]],[[[-.5,-.4],[-.5,.4],[.5,.4],[.5,-.4]]]],
    [Array.from({length:44},(_,i)=>[Math.cos(i*Math.PI/22),Math.sin(i*Math.PI/22)]),[]],
  ])for(const tier of [0,1,2]){
    const {vertices,faces}=extrude({outline,holes,size:sizes,inflate:true},'/test',(_,why)=>assert.fail(why),tier);
    const points=assertClosed(vertices,faces);
    close(new Box3().setFromPoints(points).getSize(new Vector3()).toArray(),sizes);
    const n=points.length/2;
    for(let i=0;i<n;i++){
      const p=points[i],q=points[i+n];
      assert.ok(p.z>0&&p.x===q.x&&p.y===q.y&&p.z===-q.z);
      if(holes.length)assert.ok(Math.abs(p.x)>=.08999||Math.abs(p.y)>=.11799);
    }
    assert.ok(new Set(vertices.map(v=>v[2])).size>=4);
    assert.ok(Math.abs(points[0].z)<sizes[2]*.04);
  }
  for(const shape of ['pad','padxz','padyz']){
    const source=drawing('fold* #903758 '+shape+' 30,8 2,8 16,0 30,14 19,28 12,20');
    const result=draw(source,{profile:'set'});
    assert.ok(result.ok,JSON.stringify(result.issues));
    assert.equal(result.design.parts[0].inflate,true);
    assert.equal(result.pieceCount,2);
    assert.deepEqual(compileWorkshop(result.program).parts,result.design.parts);
    assert.match(result.program,/inflate\(/);
  }
});
test('a saved draw benchmark rechecks the exact prompt, rejects mixed techniques and never counts a catalog answer',async()=>{
  const base=await mkdtemp(join(tmpdir(),'retrovisor-draw-'));
  const save=(path,json)=>writeFile(path,JSON.stringify(json));
  try{
    const item=suite('a').find(c=>c.id==='sol');
    for(const [run,guide,content] of [
      ['first','draw-contour',JSON.stringify(drawing(solid,accent))],
      ['second','draw',JSON.stringify(drawing(solid))],
      ['third','draw-contour',JSON.stringify({name:'Other',program:['a=box(1,1,1)']})],
    ]){
      const folder=join(base,run,'a');
      await mkdir(folder,{recursive:true});
      const {payload,hash}=assignment(item,'low',guide);
      await save(join(folder,'requests.json'),{version:benchmarkVersion,model:'fixture',side:'a',guide,effort:'low',
        requests:[{id:item.id,payload,hash}]});
      await save(join(folder,item.id+'.json'),{id:item.id,stamp:'2026-01-01T10:00:00Z',ms:100,hash,
        finish:'stop',content,contentHash:digest(content)});
    }
    const a=await loadSeries('first','a',base);
    const b=await loadSeries('second','a',base);
    const c=await loadSeries('third','a',base);
    assert.equal(a.guide,'draw-contour');
    assert.equal(a.rows[0].item.technique,'contour');
    assert.equal(inspectResponse(a.rows[0].item,a.rows[0].result).attempt.ok,true);
    assert.equal(inspectResponse(c.rows[0].item,c.rows[0].result).attempt.ok,false);
    assert.throws(()=>checkComparison([a,b]),/Guías distintas/);
    await assert.rejects(loadSeries('first,second','a',base),/No mezcles/);
    await assert.rejects(loadSeries('first','a',base,a),/corrección/i);
  }finally{await rm(base,{recursive:true,force:true});}
});
test('planar relief is inferred only with repeated evidence. Alone, a valid depth pair stays literal',()=>{
  const front='a #F1F1F1 xy -12,22 12,22 12,32 -12,32';
  const single=drawingProgram(drawing(front));
  assert.match(single.program,/at\(0,0\.27,-0\.12\)/);
  assert.match(single.program,/extrude\(0\.24,0\.1,0\.22/);
  const items=drawing('wall #424144 pad -15,0 15,0 15,40 -15,40',
    'left #245699 pad -20,0 -15,0 -15,18 -20,18',front,
    'middle #105788 xy 0,10 0,10 0,22 0,22',
    'line #123456 path 0,4,0 10,12,4 13,24,3');
  const log=[],out=free(items,'set',log);
  assert.equal(out.design.parts[2].outline.length,4);
  assert.ok(log.some(s=>s.includes('Contorno plano')));
  assert.equal(out.design.parts[3].shape,'sweep');
  assert.equal(out.design.parts[4].path[0][3],.01);
  assert.equal(out.free.contacts.length,0);
  assert.equal(out.free.reveals.length,0);
  const zero=free(drawing('p #123456 pad 2,0 -5,1 0,1 5,1 5,12 -5,12'),'set');
  assert.equal(zero.design.parts[0].outline.length,4);
  assert.equal(zero.design.parts[0].at[2],.02);
  assert.ok(zero.free.edits.some(s=>s.includes('Grosor nulo')));
  const blocks=free(drawing('a #B8E060 B 1,3,4 18,9,10 2,6,9 16,2,8'),'set');
  assert.equal(blocks.free.rows,2);
  assert.deepEqual(blocks.design.parts.map(p=>p.size),[[.18,.09,.1],[.16,.02,.08]]);
  assert.deepEqual(blocks.free.sourceRows,[[0],[0]]);
});
test('a pair can meet both sides of an offset support within the same bounded displacement',()=>{
  const base='base #97375A box 1,25,0 60,50,24';
  const snaps='tips* #DBCE7A ball 38,25,0 10';
  const one=draw(drawing(base,snaps));
  assert.equal(one.ok,true);
  assert.equal(one.drawing.contacts.length,1);
  assert.equal(one.drawing.contacts[0].piece,'tips');
  assert.deepEqual(one.design.parts[0],one.original.parts[0]);
  assert.ok(one.design.parts[1].at[0]<.34);
  assert.equal(withObject(one.design,'drawing',ctx=>ctx.report.islands.length),1);
  const two=draw(drawing(base.replace('1,25','6,25'),snaps.replace('38,','43,')));
  assert.equal(two.drawing.contacts.length,0);
  assert.equal(two.design.parts[1].at[0],.43);
});

test('a text-only review keeps measurements in drawing units and restricts edits to data',()=>{
  const source=drawing(solid);
  const plan=prepareDirect('actor',source,[],{free:true,art:'ps2plus'});
  const system=reviewInstructions('actor',source,true,undefined,true);
  assert.match(system,/No image is provided/);
  assert.match(system,/Retain every existing ID/);
  assert.doesNotMatch(system,/portrait\(|retarget|template\(/i);
  assert.match(reviewInstructions('actor',source),/VISUAL REVISION/);
  plan.warnings=[{part:'tip',near:'form',code:'MESH_GAP',offset:[.03,-.12,.0255],count:1}];
  plan.free.visibility={views:8,hidden:[],partial:['tip']};
  const text=JSON.parse(reviewText({plan,source},'Dale un gesto más claro'));
  assert.deepEqual(text.plan,source);
  assert.deepEqual(text.issues[0].offsetCm,[3,-12,2.55]);
  assert.ok(!('offset' in text.issues[0]));
  assert.deepEqual(text.barelyVisible,['tip']);
  assert.throws(()=>revisedInput(source,{edits:[],program:'a=box(1,1,1)'},[],true));
});

test('protected asymmetric strokes retain their original caps at unambiguous endpoints',()=>{
  const base=drawing('p* #135722 path 4,25,0,9 13,18,0,6 18,9,0,5','q* #F0DD48 ball 19,9,0 8,6,9');
  const changes={edits:[
    'p #135722 path 4,25,0,9 13,18,0,6 18,6,0,5',
    'other #135722 path -4,25,0,9 -14,28,5,6 -23,34,10,5',
    'q #F0DD48 ball 19,6,0 8,6,9'
  ]};
  const notes=[];
  const edited=revisedInput(base,changes,notes,true);
  assert.deepEqual(edited.draw,[
    changes.edits[0],changes.edits[2],changes.edits[1],'q_copy1 #F0DD48 ball -24,34,10 8,6,9'
  ]);
  assert.match(notes.at(-1),/q_copy1/);
  const a=draw(base,{adjust:false}),b=draw(edited,{adjust:false});
  assert.ok(a.ok&&b.ok);
  checkDrawingCopies(a.design.parts,b.design.parts);
  assert.equal(base.draw.length,2);
  assert.equal(revisedInput(base,changes,[],false).draw.length,3);
  assert.throws(()=>revisedInput(base,{edits:changes.edits.slice(2)},[],true),/copia/);
  assert.throws(()=>revisedInput(base,{edits:[...changes.edits,'third #135722 path -4,25,0,8 -9,26,0,4']},[],true),/copia/);
  const decorated=revisedInput(base,{edits:[...changes.edits,'otherEnd #F0DD48 ball -24,34,10 8,6,9']},[],true);
  assert.equal(decorated.draw.length,4);
  assert.equal(decorated.draw.at(-1).split(' ')[0],'otherEnd');
  assert.throws(()=>checkDrawingCopies(a.design.parts,[b.design.parts[0],b.design.parts[1]]),/copias/);
  assert.throws(()=>checkDrawingCopies([{name:'x',repeat:{count:5}}],[{name:'x',repeat:{count:4}},{name:'y'}]),/copias/);
});

test('shared XYZ points bind unrelated strokes and a one-point edit updates all their geometry',()=>{
  const input={name:'Brújula cinética',anchors:{a:[-18,12,0],b:[5,24,7],c:[24,18,4]},draw:[
    'u #762049 path @a,12 @b,9 @c,2',
    'v #ECA44D ribbon @b,4,3 22,35,3,14,4 27,39,9,1,1',
    'tip #CCA660 ball @b 12,8,9',
    'stud #245B91 dot@tip -20,4 2,2,1',
  ]};
  const literal=drawing(...input.draw.map(line=>line.replace(/@(a|b|c)\b/g,(_,k)=>input.anchors[k].join(','))));
  const {free,program}=drawingProgram(input);
  assert.equal(program,drawingProgram(literal).program);
  assert.deepEqual(free.anchors.b,{xyz:[5,24,7],rows:[0,1,2]});
  const direct=prepareDirect('actor',input,[],{free:true,technique:'anchors',art:'ps2plus'});
  const api=draw(input,{profile:'actor'});
  assert.ok(api.ok,JSON.stringify(api.issues));
  assert.deepEqual(api.drawing.anchors,free.anchors);
  const source=reviewSource(direct);
  assert.deepEqual(source,input);
  assert.match(reviewInstructions('actor',source,true,undefined,true),/shared points/);
  const edits=[];
  const altered=revisedInput(source,{anchors:{b:[11,21,6]}},edits,true);
  assert.equal(altered.draw.length,input.draw.length);
  assert.deepEqual(altered.draw,input.draw);
  assert.deepEqual(source.anchors.b,[5,24,7]);
  const after=drawingProgram(altered).program.split('\n'),before=program.split('\n');
  for(const k of [0,1,2])assert.notEqual(after[k],before[k]);
  assert.equal(after[3],before[3]);
  assert.match(edits[0],/@b/);
  assert.throws(()=>revisedInput(input,{anchors:{unknown:[0,0,0]}}),/puntos/);
  assert.ok(draw(altered,{adjust:false}).ok);
});

test('named points cannot execute expressions, expand file references or override UV coordinates',()=>{
  const a={p:[1,2,3]};
  for(const anchors of [{p:[0,0]},{p:['@p',3,4]},{p:[1,2,6000]},null,Array.of(1,2,3),{'../test':[1,2,3]},
    Object.fromEntries(Array.from({length:49},(_,i)=>['a'+i,[0,0,0]]))]){
    assert.equal(draw({...drawing('b #FF1188 ball @p 1,2,3'),anchors}).ok,false);
  }
  for(const bad of ['ball @absent 8,8,8','path @p+3,4 1,2,3,6','box @p @p','dot@c @p 1,1,1','ball @p,4,5,6 | use x']){
    const result=draw({...drawing('c #114499 ball 0,0,0 6,6,6','b #FF1188 '+bad),anchors:a});
    assert.equal(result.ok,false,bad);
  }
});

test('proportional stamps follow a resized host, centimetre marks stay literal and show measured overhang',()=>{
  const make=w=>drawing(
    'panel #234452 box 8,25,0 '+w+',20,12',
    'inlay #CC6732 stamp@panel 25,0 30,25',
    'pin #CCA660 stamp@inlay 0,0 50,50,10'
  );
  const small=draw(make(40),{adjust:false}),big=draw(make(60),{adjust:false});
  assert.ok(small.ok,JSON.stringify(small.issues));
  assert.ok(big.ok,JSON.stringify(big.issues));
  assert.deepEqual(small.design.parts[1].size.slice(0,2),[.12,.05]);
  assert.deepEqual(small.design.parts[2].size,[.06,.025,.01]);
  assert.deepEqual(big.design.parts[1].size.slice(0,2),[.18,.05]);
  assert.equal(small.drawing.visibility.oversize,undefined);
  const input=drawing('panel #234452 box 8,25,0 14,12,10','mark #CC6732 dot@panel -28,12 22,12,3');
  const plan=prepareDirect('actor',input,[],{free:true,art:'ps2plus'});
  assert.equal(plan.design.parts[1].size[0],.22);
  const packet=JSON.parse(reviewText({plan,source:reviewSource(plan)},''));
  assert.equal(packet.oversizedMarks[0].piece,'mark');
  assert.equal(packet.oversizedMarks[0].on,'panel');
  assert.ok(packet.oversizedMarks[0].spanCm[0]>packet.oversizedMarks[0].supportCm[0]);
  assert.equal(draw(drawing(...input.draw,'no #123456 stamp@panel 0,0 101,12')).ok,false);
});

test('joined segment endpoints and overlapping cuts at the same station keep a deterministic editable profile',()=>{
  const input={anchors:{a:[3,17,0]},...drawing(
    'mass #112233 Y 0,0,0,16,16 @a,14,20 -3,17,0,14,20 0,23,0,10,10',
    'line #F0DD48 line@mass 2 -25,-32 -12,0 -12,0 20,22'
  )};
  const edits=[],program=drawingProgram(input,edits).program;
  assert.ok(edits.some(e=>/solapadas/.test(e)));
  assert.ok(edits.some(e=>/repetidos/.test(e)));
  const clean=drawing('mass #112233 Y 0,0,0,16,16 0,17,0,20,20 0,23,0,10,10',
    'line #F0DD48 line@mass 2 -25,-32 -12,0 20,22');
  assert.equal(program,drawingProgram(clean).program);
  assert.ok(draw(input).ok);
  assert.throws(()=>drawingProgram({...input,anchors:{a:[25,17,0]}}),/Secciones separadas/);
  assert.throws(()=>drawingProgram(drawing(clean.draw[0],'a #987612 line@mass 1 5,6 5,6')),/dos puntos/);
});

test('a surface mark can target an unambiguous point, but never chooses between tied surfaces',()=>{
  const make=(d,name='rear')=>({
    ...drawing(
      name+' #434143 box @west 22,24,12',
      'block #099944 box @west 30,30,'+d,
      'a #AABBCC line@west 2 23,10 0,24 33,33'
    ),anchors:{west:[3,42,19]},
  });
  const result=draw(make(22),{adjust:false});
  assert.equal(result.design.parts.at(-1).on,'block');
  assert.match(result.drawing.edits.join(' '),/@west/);
  const tie=draw(make(12));
  assert.equal(tie.ok,false);
  assert.equal(tie.issues[0].path,'/draw/2');
  assert.match(tie.issues[0].suggestion,/inequívoca/);
  assert.equal(draw(make(22,'west'),{adjust:false}).design.parts.at(-1).on,'west');
});

test('a buried panel carries both projected lines and stamps rigidly, with all coordinates recoverable',()=>{
  const request=drawing(
    'shell #223344 ball 2,96,6 26,26,22',
    'medal #EEE4BF ball 2,96,6 18,20,14',
    'pin #221123 stamp@medal 27,8 12,14',
    'dark #775526 line@medal 1 -40,-18 -12,-44 28,-14',
    'stand #568734 box 2,48,4 8,72,8');
  const raw=draw(request,{adjust:false}),result=draw(request);
  assert.deepEqual(raw.drawing.visibility.hidden,['medal','pin','dark']);
  assert.deepEqual(result.drawing.visibility.hidden,[]);
  assert.deepEqual(result.drawing.reliefs[0].carry,['pin','dark']);
  assert.deepEqual(raw.design,result.original);
  for(const [i,p] of result.design.parts.entries()){
    if(i===1)assert.ok(p.at[2]>raw.design.parts[i].at[2]);
    else assert.deepEqual(p,raw.design.parts[i]);
  }
  assert.deepEqual(compileWorkshop(result.program).parts,result.design.parts);
  assert.deepEqual(buildObjectGLB(result.design).glb,
    buildObjectGLB({...compileWorkshop(result.program),name:result.design.name}).glb);
  assert.deepEqual(draw(request,{profile:'set'}).design.parts,raw.design.parts);
});
