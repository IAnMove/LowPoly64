import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Vector3 } from 'three';
import { makeProp } from '../src/modules/retro/props.js';
import { createSet } from '../src/modules/retro/set.js';
import { reviewSetView } from '../src/modules/retro/watch-review.js';
import { validateToolArguments } from '../src/modules/agent/tool-validation.js';

const accept=plan=>validateToolArguments('compose_set',plan);
const palette=era=>Object.assign(()=>null,{era});
const build=(item,era='ps1')=>makeProp(palette(era),{x:0,z:0,...item},()=>.5,false);
function signature(root){
  const values=[];
  root.traverse(obj=>{
    if(!obj.isMesh)return;
    const geometry=obj.geometry,pos=geometry.attributes.position;
    assert.ok([...pos.array].every(Number.isFinite));
    assert.ok(pos.count<=4096);
    assert.ok(geometry.index.count/3<=8192);
    assert.equal(geometry.attributes.uv.count,pos.count);
    const ids=geometry.index.array;
    for(let i=0;i<ids.length;i+=3){
      const [a,b,c]=Array.from(ids.slice(i,i+3),j=>new Vector3().fromBufferAttribute(pos,j));
      assert.ok(b.sub(a).cross(c.sub(a)).lengthSq()>0,'degenerate face '+i/3+' '+obj.name);
    }
    values.push([...pos.array]);
  });
  return values;
}

test('the ironwork is opaque, glass is transparent, and the assembly stays within editable mesh limits',()=>{
  const shell={kind:'room',size:[18,7.2,15],material:'glass',trim:'#327daa'};
  const hall=build(shell);
  assert.equal(hall.children.length,4);
  const layers=hall.children.map(c=>c.children[0].material.opacity);
  assert.ok(layers[0]>.05&&layers[0]<.38);
  assert.ok(layers.slice(1).every(a=>a===1));
  assert.deepEqual(signature(hall),signature(build(shell)));
  for(const size of [[.001,.001,.001],[110,110,110],[.001,110,.001]]){
    const huge=build({...shell,size});
    signature(huge);
    const actual=new Box3().setFromObject(huge,true).getSize(new Vector3()).toArray();
    assert.ok(actual.every((n,i)=>n>=size[i]*.97&&n<=size[i]*1.01),actual+' '+size);
  }
  const plan=accept({camera:[0,1.3,9,0,1.4,0],items:[
    {...shell,x:0,z:0,size:[8,4,8]},{kind:'sphere',x:0,z:0,y:1.4,radius:.7,label:'mirror'}],watch:['mirror']});
  const visible=args=>reviewSetView(args,{search:false}).current.subjects[0].visible;
  assert.ok(visible(plan)>70);
  plan.items[0].material='stone';
  assert.equal(visible(plan),0);
});

test('palm crowns are sized 3D leaves with stable geometry at all three resolutions',()=>{
  const spec={kind:'palm',size:[4,6,3],trim:'#854',color:'#384',x:0,z:0};
  for(const era of ['ps1','ps2','n64']){
    const tree=build(spec,era);
    const shape=signature(tree);
    assert.equal(shape.length,3);
    assert.deepEqual(shape,signature(build(spec,era)));
    const box=new Box3().setFromObject(tree,true);
    assert.equal(box.min.y,0);
    assert.ok(Math.abs(box.max.y-6)<.00001);
    assert.ok(box.max.x<=2.00001&&box.min.x>=-2.00001&&box.max.z<=1.50001&&box.min.z>=-1.50001);
    assert.ok(box.max.x-box.min.x>3&&box.max.z-box.min.z>2.3);
  }
  const data=accept({era:'ps1',ground:'none',seed:9,items:[{...spec,repeat:2,step:[7,0]}]});
  const scene=()=>createSet(palette('ps1'),data,{points:[]}).map(signature);
  const crowns=scene();
  assert.equal(crowns.length,2);
  assert.notDeepEqual(crowns[0],crowns[1]);
  assert.deepEqual(crowns,scene());
});
