import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Vector3, Shape, Path, ShapeGeometry } from 'three';
import { draw } from '../object-api.js';
import { withObject } from '../src/modules/objects/object-report.js';
import { buildObjectGLB } from '../src/modules/objects/object-glb.js';
import { compileWorkshop } from '../src/modules/objects/workshop.js';
import { inkOutline } from '../src/modules/objects/ink-outline.js';
import { printFor } from '../src/modules/objects/print-map.js';
import { inkLayer, reflectedMarks } from '../src/modules/objects/front-art.js';
import { revisedInput, reviewInstructions } from '../src/modules/agent/direct-review.js';

const palette={a:'#436578',g:'#EEC342',b:'#242044',f:'#D76F84',p:'#EDE4D9'};
const drawing=(...lines)=>({name:'Prueba',palette,draw:lines});
const src='foil* a pad 0,10 12,4 17,26 28,34 36,19 24,8';
const art=' | border g 6,4 | fill b -60,-58 40,-50 28,75 | ink f 5 -34,-30 14,24 63,26 | oval p 24,15 16,18';

test('front paint follows the outline, holes and physical scale of the actual mesh',()=>{
  const shape=new Shape();
  const rectangle=(p,w,h)=>p.moveTo(-w,-h).lineTo(w,-h).lineTo(w,h).lineTo(-w,h).closePath();
  rectangle(shape,2,1);
  const hole=new Path();
  rectangle(hole,.3,.2);
  shape.holes.push(hole);
  const mesh=new ShapeGeometry(shape);
  const bounds=new Box3().setFromBufferAttribute(mesh.attributes.position);
  const data=[mesh,bounds.getCenter(new Vector3()),bounds.getSize(new Vector3()),new Vector3(1,1,1),104];
  const distance=inkOutline(...data,{pixels:400000});
  assert.ok(Math.abs(distance(.95,0)-.05)<.012);
  assert.ok(Math.abs(distance(0,.9)-.05)<.012);
  assert.ok(Math.abs(distance(.2,0)-.05)<.012);
  assert.ok(distance(.61,0)>.27);
  assert.equal(inkOutline(...data,{pixels:1}),undefined);
  mesh.dispose();
});

test('mirrored polygons, strokes and ovals preserve layer order and use no additional triangles',()=>{
  const result=draw(drawing(src+art),{adjust:false}),raw=draw(drawing(src),{adjust:false});
  assert.ok(result.ok,JSON.stringify(result.issues));
  assert.deepEqual(result.design.parts[0].marks.map(m=>m.op),['border','fill','ink','oval']);
  const marks=result.design.parts[0].marks;
  assert.deepEqual(marks[3].points,[.24,.15,.32,.36]);
  assert.deepEqual(reflectedMarks(reflectedMarks(marks)),marks);
  const sample=inkLayer(marks,new Array(16).fill('#778899'),false,()=>.07);
  assert.equal(sample.palette[sample.pixel(.24,.15,1,1,4)],palette.p.toLowerCase());
  assert.equal(sample.palette[sample.pixel(-.9,.8,1,1,4)],palette.g.toLowerCase());
  assert.equal(sample.palette[sample.pixel(-.9,.8,-1,-1,4)],'#778899');
  const read=design=>withObject(design,'compile',({group})=>group.children.map(node=>{
    const mesh=node.children[0],image=printFor(mesh).image;
    const pos=mesh.geometry.attributes.position;
    const span=new Box3().setFromObject(node,true).getSize(new Vector3()).toArray();
    const used=new Set(image.rows.join('').match(/../g).map(s=>parseInt(s,16)));
    return {span,marks:[0,1,2,3].map(i=>[...used].filter(n=>n>=91+16*i&&n<107+16*i).length),
      triangles:(mesh.geometry.index?.count??pos.count)/3,valid:Math.max(...used)<image.palette.length};
  }));
  const bare=read(raw.design),paint=read(result.design);
  assert.equal(paint.length,2);
  paint.forEach((value,i)=>{
    assert.equal(value.triangles,bare[i].triangles);
    assert.ok(value.valid);
    assert.ok(value.marks.every(n=>n>0),JSON.stringify(value.marks));
    assert.ok(value.span.every((n,j)=>Math.abs(n-bare[i].span[j])<1e-6));
  });
  const replay={...compileWorkshop(result.program),name:result.design.name};
  assert.deepEqual(replay.parts,result.design.parts);
  assert.deepEqual(buildObjectGLB(result.design).glb,buildObjectGLB(replay).glb);
});

test('paint coexists with repeated pieces, reviews, normalized points and projected XYZ',()=>{
  const input=drawing('p a box 0,5,0 12,10,9 | row 3,16,0,0 | border p 4',
    'c b ball 18,48,4 20,20,10 | oval f 20,46,9 15,28',
    'q g path -15,38,2 9,30,4 | ink a 4 -15,38,2 9,30,4',
    's f oval 21,12 0,0 13,7 | fill b -30,40 0,-70 40,20');
  const result=draw(input,{adjust:false});
  assert.ok(result.ok,JSON.stringify(result.issues));
  assert.deepEqual(result.design.parts[1].marks[0].points,[.2,-.2,.3,.56]);
  assert.equal(result.design.parts[3].shape,'sphere');
  assert.match(result.program,/repeat\(3,/);
  assert.match(reviewInstructions('object',input),/border color/);
  const edited=revisedInput(input,{edits:[input.draw[0].replace('border p','border b')]},[]);
  const next=draw(edited,{adjust:false});
  assert.equal(next.design.parts[0].marks[0].color,palette.b);
  assert.deepEqual(result.design.parts.slice(1),next.design.parts.slice(1));
  assert.ok(result.drawing.edits.some(s=>s.includes('XYZ')));
});

test('paint never evaluates expressions, reads files, includes commands or silently accepts invalid coordinates',()=>{
  for(const field of ['border b 10,43','oval b 0,0 0,40','fill file:///bad 4,0 0,0 0,4',
    'fill a -120,0 0,4 40,4','oval a 90,0,2 4,4','border a 3 | use model','ink g -3 0,0 0,10',
    'ink a 3 0,0 Math.random()','fill a 0,0 1,1','row 3,1,1,1 | row 4,0,1,1',
    'border a 1'+' | border b 2'.repeat(12)]){
    const value=draw(drawing(src+' | '+field));
    assert.equal(value.ok,false,field);
    assert.equal(value.issues[0].path,'/draw/0');
  }
});

test('depth inference is reversible and needs both repeated dimensional evidence and genuinely buried art',()=>{
  const panel=(name,y,x,w,h,d=y)=>{
    const l=x-w/2,r=x+w/2,b=y-h/2,t=y+h/2;
    return name+' '+(name==='b'?'g':'a')+' pad 0,'+d+' '+l+','+b+' '+r+','+b+' '+r+','+t+' '+l+','+t+' | oval p 0,0 30,30';
  };
  const input=drawing(panel('a',54,0,24,24),panel('b',54,0,14,14,52),
    panel('c',60,16,12,16),panel('d',40,-15,14,15),panel('e',48,14,16,15));
  const raw=draw(input,{adjust:false}),result=draw(input),scene=draw(input,{profile:'set'});
  assert.ok(raw.drawing.visibility.hidden.includes('b'));
  assert.equal(result.drawing.depths.length,5);
  assert.deepEqual(result.drawing.visibility.hidden,[]);
  assert.deepEqual(result.original,raw.design);
  assert.deepEqual(scene.design,raw.design);
  assert.deepEqual(compileWorkshop(result.program).parts,result.design.parts);
  for(const [i,p]of result.design.parts.entries()){
    const src=raw.design.parts[i];
    assert.deepEqual(p.outline,src.outline);
    assert.deepEqual(p.marks,src.marks);
    assert.deepEqual(p.size.slice(0,2),src.size.slice(0,2));
    assert.ok(p.size[2]<src.size[2]);
  }
  const intentional=draw(drawing(...input.draw.slice(0,2)));
  assert.equal(intentional.drawing.depths,undefined);
  assert.equal(intentional.design.parts[0].size[2],.54);
  assert.equal(draw(drawing(...input.draw.filter((_,i)=>i!==1))).drawing.depths,undefined);
});
