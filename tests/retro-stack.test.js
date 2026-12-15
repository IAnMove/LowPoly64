import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, BoxGeometry, Group, Mesh, Vector3 } from 'three';
import { validateToolArguments } from '../src/modules/agent/tool-validation.js';
import { fillSurface } from '../src/modules/retro/stack.js';
import { isolate } from '../src/modules/retro/isolate.js';
import { dependencies } from '../src/modules/retro/assembly.js';

const validate=args=>validateToolArguments('compose_set',args);
const piece={def:'unit',kind:'box',size:[.3,.24,.14],x:2,y:1,z:0};
const top={kind:'box',size:[.94,.04,.48],x:0,z:0,fill:{of:'unit',cols:3,rows:2,layers:2,margin:.04}};
const box=object=>new Box3().setFromObject(object,true);
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' differs from '+b);

test('stack copies touch a local deck even with offset pivots, a mirror, rotation and a second layer',()=>{
  const plan=validate({items:[piece,top]});
  const board=new Group();
  const build=spec=>{
    assert.equal(spec.of,'unit');
    const group=new Group(),body=new Mesh(new BoxGeometry(...piece.size));
    body.position.set(piece.x,piece.y,piece.z);
    group.add(body);
    const fin=new Mesh(new BoxGeometry(.06,.05,.22));
    fin.position.set(1.83,1.14,0);
    group.add(fin);
    return group;
  };
  const report=fillSurface(board,plan.items[1],build);
  assert.equal(report.count,12);
  assert.ok(report.scale<1&&report.scale>0);
  assert.equal(board.children.length,12);
  const items=board.children.map(box);
  for(const [i,b] of items.entries()){
    if(i<6)near(b.min.y,.02);
    else near(b.min.y,items[i-6].max.y);
    assert.ok(b.max.x<.43&&b.min.x>-.43&&b.max.z<.2&&b.min.z>-.2);
    if(i%3)assert.ok(b.min.x>items[i-1].max.x);
    if(i%6>=3)assert.ok(b.min.z>items[i-3].max.z);
  }
  board.rotation.y=1.36;board.scale.set(-1.7,1.7,1.7);board.position.set(-1,2,-3);
  board.updateMatrixWorld(true);
  for(const [i,child] of board.children.entries()){
    const world=box(child);
    if(i<6)near(world.min.y,2+.02*1.7);
    else near(world.min.y,box(board.children[i-6]).max.y);
  }
  assert.deepEqual(plan.items,[piece,top]);
});

test('one small object keeps its dimensions and sits on the top of a counter',()=>{
  const board=new Group();
  const input={kind:'counter',fill:{of:'unit',yaw:90}};
  const out=fillSurface(board,input,({yaw})=>{
    const mesh=new Mesh(new BoxGeometry(.3,.4,.7));
    mesh.rotation.y=yaw*Math.PI/180;
    return mesh;
  });
  assert.equal(out.scale,1);
  const placed=box(board.children[0]);
  near(placed.min.y,1.05);
  near(placed.getSize(new Vector3()).x,.7);
});

test('fill names are bounded, acyclic, and retained by the editable isolated recipe',()=>{
  const nested={kind:'copy',x:0,z:0,of:'unit',def:'bundle'};
  const shelf={...top,fill:{of:'bundle'},def:'display'};
  const copy={kind:'copy',of:'display',label:'cabinet',x:0,z:0};
  const items=[piece,nested,shelf,copy,{...piece,def:'unrelated'}];
  const before=structuredClone(items);
  assert.deepEqual(dependencies(items,[copy]),[piece,nested,shelf]);
  const slice=isolate({items},'items-3');
  assert.deepEqual(slice.args.items,[piece,nested,shelf,copy]);
  assert.equal(validate(slice.args).items.length,4);
  assert.deepEqual(items,before);
  assert.throws(()=>validate({items:[top]}),/Missing part definition/);
  assert.throws(()=>validate({items:[{...top,def:'unit'},top]}),/Circular/);
  assert.throws(()=>validate({items:[{...top,def:'unit',fill:{of:'bundle'}},nested,top]}),/Circular/);
  assert.throws(()=>validate({items:[piece,{...top,repeat:24,step:[1,0]}]}),/320/);
  assert.throws(()=>validate({items:[piece,{...top,repeat:3,step:[1,0],fill:{of:'unit',rows:12,cols:10}}]}),/36/);
  for(const change of [{kind:'sphere'},{roll:2},{pitch:90},{fill:{of:'unit',margin:.24}},
      {fill:{of:'unit',rows:0}},{fill:{of:'unit',layers:2.4}},{fill:{of:'unit',url:'https://example.invalid'}}])
    assert.throws(()=>validate({items:[piece,{...top,...change}]}));
});

test('open boxes pack from the inside floor and subtract the wall before shrinking cargo',()=>{
  const support={...top,size:[1,.62,.56],wall:.04,fill:{of:'unit',cols:2,rows:1,layers:2,margin:.02}};
  const spec=validate({items:[piece,support]}).items[1],node=new Group();
  const report=fillSurface(node,spec,()=>new Mesh(new BoxGeometry(.44,.16,.44)));
  near(report.scale,.96);
  const a=box(node.children[0]),b=box(node.children[2]);
  near(a.min.y,-.31+.04);
  near(b.min.y,a.max.y);
  assert.ok(a.min.x>-.44&&a.max.x<0&&a.max.z<.22);
  for(const invalid of [{...support,fill:{of:'unit',margin:.245}},{...support,wall:.28},
    {...support,bevel:.01},{...support,opening:{width:.33,height:.72}}]){
    assert.throws(()=>validate({items:[piece,invalid]}));
  }
});
