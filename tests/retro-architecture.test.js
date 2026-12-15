import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { resolveSet } from '../src/modules/retro/layout.js';
import { roofMesh } from '../src/modules/retro/roofs.js';
import { validateToolArguments } from '../src/modules/agent/tool-validation.js';
import { assemblyCost } from '../src/modules/retro/assembly.js';

const world={horizon:'spires'},ground='none';
const block={kind:'box',size:[8,.18,4],x:0,y:-.18,z:0};
const supports={kind:'column',radius:.1,height:.9,repeat:5,step:[1,0],x:-2,z:-1};
const beam={kind:'beam',x:-2.1,y:1,z:-1,end:[2.1,1,-1],radius:.06};
const roof={kind:'roof',x:10,y:2,z:-11,size:[2,1.8,2]};
const base={kind:'cylinder',x:10,y:-.5,z:-11,size:[1.6,5,1.6]};
const plan={world,ground,actors:[{x:0,z:.7}],items:[block,supports,beam,base,roof]};
const valid=p=>validateToolArguments('compose_set',p);

test('one slab, an entire row under a beam and a tower agree at their contact points',()=>{
  const result=resolveSet(valid(plan));
  const [landing,posts,rail,tower,cover]=result.plan.items;
  assert.equal(landing.y,-.09);
  assert.ok(posts.height>=rail.y-rail.radius&&posts.height<rail.y);
  assert.equal(cover.roofShape,'spire');
  assert.equal(cover.y,tower.y+2.5);
  assert.deepEqual(result.adjustments.fits.map(o=>o.kind),['deck','rail','roof']);
  assert.deepEqual(resolveSet(valid(result.plan)).plan,result.plan);
  assert.deepEqual(result.plan.actors,plan.actors);
  assert.equal(block.y,-.18);assert.equal(supports.height,.9);assert.equal(roof.roofShape,undefined);
});

test('literal drawings, deliberate gaps, weak evidence and detached canopies stay as drawn',()=>{
  for(const input of [{...plan,snap:false},{...plan,world:undefined},
    {...plan,items:plan.items.map(o=>({...o,fit:false}))},
    {...plan,actors:[{x:5,z:1}],items:[block,supports,{...beam,z:-1.6},base,{...roof,roofShape:'gable'}]},
    {...plan,actors:[],items:[block,base,{...roof,x:9.9}]},
    {...plan,items:[{...block,y:-.145},supports,{...beam,y:1.16,end:[2.1,1.16,-1]}]}])
    assert.deepEqual(resolveSet(input).plan,input);
});

test('hip, spire and dome volumes have exact extents and non-zero triangle area',()=>{
  for(const roofShape of ['hip','spire','dome']){
    const row={...roof,roofShape,trim:'#fe0',material:'shingles'};
    const accepted=valid({items:[row]});
    assert.equal(assemblyCost(accepted),2);
    for(const low of [false,true]){
      const {vertices,faces,uvs}=roofMesh(roofShape,[3,4,2],low);
      assert.equal(uvs.length,vertices.length);
      for(const [i,limit] of [1.5,4,1].entries())
        assert.equal(Math.max(...vertices.map(p=>p[i])),limit);
      for(const f of faces){
        const [a,b,c]=f.map(k=>new Vector3(...vertices[k]));
        assert.ok(a.sub(b).cross(c.sub(b)).lengthSq()>1e-12);
      }
    }
  }
  assert.throws(()=>valid({items:[{...block,roofShape:'dome'}]}));
});
