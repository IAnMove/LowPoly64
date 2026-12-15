import test from 'node:test';
import assert from 'node:assert/strict';
import { Ray, Vector3 } from 'three';
import { validateToolArguments } from '../src/modules/agent/tool-validation.js';
import { assemblyCost } from '../src/modules/retro/assembly.js';
import { handleMeshes, solidMesh } from '../src/modules/retro/solid-mesh.js';

const build=row=>validateToolArguments('compose_set',{items:[row]});
const vase={kind:'lathe',x:0,z:0,wall:.01,profile:[[.052,0],[.07,.004],[.086,.105],[.084,.112]],handle:true};
const points=mesh=>mesh.vertices.map(p=>new Vector3(...p));

function checkMesh(mesh){
  const p=points(mesh),edges=new Map();
  const key=i=>p[i].toArray().map(c=>Math.round(c*1e7)).join(',');
  assert.ok(p.every(v=>v.toArray().every(Number.isFinite)));
  assert.equal(p.length,mesh.uvs.length);
  for(const [a,b,c] of mesh.faces){
    const u=p[b].clone().sub(p[a]),v=p[c].clone().sub(p[a]);
    assert.ok(u.cross(v).length()>1e-10,'non-degenerate triangle');
    for(const [i,j] of [[a,b],[b,c],[c,a]]){
      const k=key(i)+'/'+key(j);
      edges.set(k,(edges.get(k)??0)+1);
    }
  }
  for(const [key,n] of edges){
    assert.equal(n,1);
    assert.ok(edges.has(key.split('/').reverse().join('/')),'watertight tube');
  }
}

for(const era of ['ps1','ps2']){
  test(era+' handle follows both facets of a tapered wall without entering the cavity',()=>{
    for(const side of ['front','back','right','left']){
      const row={...vase,handle:{side}};
      assert.deepEqual(build(row).items[0],row);
      const shell=solidMesh(row,era),vertices=points(shell);
      const [loop]=handleMeshes(row,era);
      checkMesh(loop);
      const dir=new Vector3(...{front:[0,0,1],back:[0,0,-1],right:[1,0,0],left:[-1,0,0]}[side]);
      let lower=0,upper=0;
      for(const point of points(loop)){
        const ray=new Ray(point.clone().addScaledVector(dir,1),dir.clone().negate());
        const hits=shell.faces.map(([a,b,c])=>ray.intersectTriangle(vertices[a],vertices[b],vertices[c],false,new Vector3()))
          .filter(Boolean).map(p=>p.dot(dir)).sort((a,b)=>b-a);
        const first=hits[0],inside=hits.find(depth=>depth<first-1e-5);
        assert.ok(Number.isFinite(first)&&Number.isFinite(inside));
        const projection=point.dot(dir);
        assert.ok(projection>inside+.0001,'the handle must not enter the hollow volume');
        if(projection<first){
          if(point.y<.055)lower++;else upper++;
        }
      }
      assert.ok(lower>=6&&upper>=6,'both ends must enter the material');
    }
  });
}

test('mounts are optional, editable and cost one piece each on a vertical solid',()=>{
  const base={kind:'box',size:[.8,1,.6],x:0,z:0,wall:.02,handle:{side:'both',from:.15,to:.9,radius:.05,reach:.24}};
  assert.equal(assemblyCost(build(base)),3);
  assert.equal(assemblyCost(build(vase)),2);
  const {handle:omit,...plain}=vase;
  assert.equal(assemblyCost(build(plain)),1);
  for(const row of [base,{...base,kind:'cylinder',roll:90,wall:undefined}]){
    const pair=handleMeshes(row,'ps2');
    assert.equal(pair.length,2);
    pair.forEach(checkMesh);
    const maxX=Math.max(...points(pair[0]).map(p=>p.x)),minX=Math.min(...points(pair[1]).map(p=>p.x));
    assert.ok(Math.abs(maxX+minX)<1e-6&&maxX>.67);
  }
  for(const handle of [false,{from:.5,to:.3},{radius:.8},{reach:.001},{side:'up'},{side:'right',script:1}]){
    assert.throws(()=>build({...vase,handle}));
  }
  for(const row of [{kind:'sphere',x:0,z:0,handle:true},{...vase,wall:undefined,profile:[[.2,0],[.16,.5],[.12,.1]]},
    {...base,opening:{side:'right',width:.32,height:.5}},{...base,handle:{from:.005,to:.95}}])
    assert.throws(()=>build(row));
});
