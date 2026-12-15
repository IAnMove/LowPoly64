import test from 'node:test';
import assert from 'node:assert/strict';
import { sweepFrames, undersideCurve, bandSample } from '../src/modules/retro/bends.js';
import { Vector3 } from 'three';
import { checkSolid, extrusionOutline } from '../src/modules/retro/solid-fields.js';
import { blockMesh } from '../src/modules/retro/block-mesh.js';
import { solidMesh } from '../src/modules/retro/solid-mesh.js';

// Weld UV seams by position only for the test. Every material edge must be
// traversed twice, once in each direction, including caps, corners and poles.
function inspect(spec, era = 'ps2') {
  const { vertices, faces, uvs } = spec.kind==='box'?blockMesh(spec):solidMesh(spec, era);
  assert.ok(vertices.length < 600 && faces.length < 1000);
  assert.equal(uvs.length, vertices.length);
  assert.ok(vertices.every(p => p.length === 3 && p.every(Number.isFinite)));
  assert.ok(uvs.every(p => p.length === 2 && p.every(v => v >= 0 && v <= 1)));
  const key = vertices.map(p => p.map(n => Math.round(n * 1e6)).join(','));
  const edges = new Map();
  let volume = 0;
  for (const face of faces) {
    const [a, b, c] = face.map(i => new Vector3(...vertices[i]));
    assert.ok(b.clone().sub(a).cross(c.clone().sub(a)).lengthSq() > 0);
    volume += a.dot(b.cross(c)) / 6;
    const [[x, y], [u, v], [s, t]] = face.map(i => uvs[i]);
    assert.ok(Math.abs((u - x) * (t - y) - (s - x) * (v - y)) > 1e-10);
    for (let k = 0; k < 3; k++) {
      const start = key[face[k]], end = key[face[(k + 1) % 3]];
      const id = [start, end].sort().join('/');
      const directions = edges.get(id) ?? [];
      directions.push(start < end ? 1 : -1);
      edges.set(id, directions);
    }
  }
  for (const directions of edges.values()) {
    assert.equal(directions.length, 2);
    assert.equal(directions[0], -directions[1]);
  }
  assert.ok(volume > 0);
  return { vertices, volume, count: faces.length };
}

test('lathe disks, horizontal steps, cones and poles stay closed in both eras', () => {
  for (const profile of [
    [[.4, 0], [.4, .1], [.2, .1], [.1, 1]],
    [[0, 0], [.4, 0], [.2, .5], [0, 1]],
    [[.2, 0], [0, 1]],
    Array.from({ length: 16 }, (_, i) => [.5 + .1 * Math.cos(i), i / 2]),
  ]) {
    const spec = { kind: 'lathe', profile };
    assert.ok(inspect(spec, 'ps1').count < inspect(spec).count);
  }
});

test('extrude handles concave polygons, both windings, redundant corners and a closing point', () => {
  const outline = [[0, 0], [1, 0], [2, 0], [2, 2], [1, 1], [0, 2], [0, 0]];
  const original = structuredClone(outline);
  for (const profile of [outline, outline.slice().reverse()]) {
    assert.equal(extrusionOutline(profile).length, 5);
    const { vertices, volume } = inspect({ kind: 'extrude', profile, depth: .5 });
    assert.ok(Math.abs(volume - 1.5) < 1e-6);
    assert.ok(vertices.every(p => Math.abs(p[2]) === .25));
  }
  assert.deepEqual(outline, original);
});

test('pipe and ring create closed meshes with reduced PS1 tessellation and no closing seam holes', () => {
  for (const spec of [
    { kind: 'ring' }, { kind: 'ring', radius: .04 }, { kind: 'ring', arc: 180 }, { kind: 'ring', arc: 26 },
    { kind: 'pipe', profile: [[0, 0, 0], [1, 1, 1]] },
    { kind: 'pipe', profile: [[0, 0, 0], [1, 1, 1], [2, 1, -1]] },
    { kind: 'pipe', profile: [[1, 0, 0], [0, 1, 0], [-1, 0, 0], [0, -1, 0], [1, 0, 0]] },
    { kind: 'pipe', profile: Array.from({ length: 16 }, (_, i) => [i, Math.sin(i), 0]) },
  ]) assert.ok(inspect(spec, 'ps1').count < inspect(spec).count);
  const arch = inspect({ kind: 'ring', arc: 180, radius: 1.1, thickness: .1 });
  assert.ok(arch.vertices.every(([, y]) => y >= 0));
  assert.ok(arch.vertices.some(([, y]) => Math.abs(y - 1.2) < 1e-6));
});

test('closing a lathe along its own axis costs no extra triangles or retries',()=>{
  const profile=[[0,0],[4.4,0],[4.4,.18],[0,.18]];
  const expected=solidMesh({kind:'lathe',profile},'ps2');
  for (const end of [[0,0],[0,.001]]){
    const closed={kind:'lathe',profile:[...profile,end]};
    assert.deepEqual(solidMesh(closed,'ps2'),expected);
    inspect(closed);
  }
});

test('shape-specific validation rejects collapsed or invalid outlines before building', () => {
  for (const item of [
    { kind: 'ring', radius: .04, thickness: .04 }, { kind: 'ring', profile: [[0, 0], [0, 1]] },
    { kind: 'ring', arc: Infinity }, { kind: 'ring', arc: 3600 }, { kind: 'ring', radius: -1 },
    { kind: 'box', profile: [[0, 0], [1, 1]] }, { kind: 'lathe', arc: 180 },
    { kind: 'extrude', profile: [[0, 0], [1, 1], [2, 2]] },
    { kind: 'extrude', profile: [[0, 0], [1, 1], [1, 0], [0, 1]] },
    { kind: 'lathe', profile: [[-1, 0], [1, 2]] },
    { kind: 'lathe', profile: [[1, 0], [0, 1], [1, 2]] },
    { kind: 'lathe', profile: [[1, 1], [1, 0]] },
    { kind: 'lathe', profile: [[0, 0], [0, 1]] },
    { kind: 'pipe', profile: [[0, 0, 0], [1, 1]] },
    { kind: 'pipe', profile: [[0, 0, 0], [0, 0, 0]] },
    { kind: 'pipe', profile: [[0, 0, 0], [1, 1, 1], [0, 0, 0]] },
  ]) {
    assert.ok(checkSolid(item), JSON.stringify(item));
    assert.throws(() => solidMesh(item, 'ps2'), RangeError);
  }
});

test('bevels stay inside all three original dimensions, with closed faces and UVs',()=>{
  const size=[.23,.08,.19];
  for(const settings of [{bevel:.01},{bevel:.04},{material:'leather'}]){
    const row={kind:'box',size,...settings};
    assert.equal(checkSolid(row),undefined);
    const {vertices,volume}=inspect(row);
    for(let i=0;i<3;i++){
      const xs=vertices.map(v=>v[i]);
      assert.ok(Math.abs(Math.max(...xs)-size[i]/2)<1e-6);
      assert.ok(Math.abs(Math.min(...xs)+size[i]/2)<1e-6);
    }
    assert.ok(volume<size[0]*size[1]*size[2]);
  }
  assert.equal(blockMesh({kind:'box',size,material:'leather',bevel:0}),undefined);
  assert.equal(blockMesh({kind:'box',size}),undefined);
  assert.ok(checkSolid({kind:'box',size,bevel:.05}));
  assert.ok(checkSolid({kind:'cylinder',size,bevel:.02}));
});

test('open solids support a descending interior and a compact radial wall, including the floor',()=>{
  const shell={kind:'lathe',profile:[[0,0],[.15,0],[.23,.14],[.22,.16],[.14,.033],[0,.033]]};
  const raw={kind:'lathe',profile:[[.1,0],[.14,.03],[.16,.11],[.08,.24],[.085,.25]]};
  const wall={...raw,wall:.009};
  for(const era of ['ps1','ps2']){
    inspect(shell,era);
    const hollow=inspect(wall,era);
    assert.ok(hollow.volume>0 && hollow.volume<inspect(raw,era).volume*.55);
    assert.ok(hollow.vertices.some(([x,y,z])=>Math.abs(y-.009)<1e-8&&x===0&&z===0));
    assert.ok(hollow.vertices.some(([x,y,z])=>Math.abs(y-.25)<1e-8&&Math.abs(Math.hypot(x,z)-.076)<1e-7));
    assert.deepEqual(solidMesh(wall,era),solidMesh(structuredClone(wall),era));
  }
  for(const bad of [
    {...raw,wall:.19},{...shell,wall:.002},{kind:'sphere',wall:.005},
    {kind:'lathe',profile:[[0,0],[.1,0],[.16,.3],[.23,.15],[0,.02]]},
    {kind:'lathe',profile:[[0,0],[.1,0],[.16,.3],[.13,.15],[.08,.24],[0,.02]]},
    {kind:'lathe',wall:.01,profile:[[0,0],[.12,.15],[0,.4]]},
  ])assert.throws(()=>solidMesh(bad,'ps2'),RangeError);
});

test('box walls and side openings produce one closed mesh with exact interior volume and planar UVs',()=>{
  const base={kind:'box',size:[4,3,2]};
  const hollow={...base,wall:.1};
  const expect=(spec,volume)=>{
    assert.equal(checkSolid(spec),undefined);
    assert.ok(Math.abs(inspect(spec).volume-volume)<1e-8);
    assert.deepEqual(blockMesh(spec),blockMesh(structuredClone(spec)));
  };
  expect(hollow,24-3.8*2.9*1.8);
  for(const side of ['front','back','left','right']){
    const depth=side==='front'||side==='back'?2:4;
    for(const sill of [0,.38]){
      const opening={side,width:1,height:1.75,offset:-.24,sill};
      expect({...base,opening},24-depth*1.75);
      expect({...hollow,opening:{...opening,sill:sill||undefined}},24-3.8*2.8*1.8-.1*1.75);
    }
  }
  for(const spec of [{...hollow,wall:1},{...hollow,bevel:.01},{...base,opening:{width:3.91,height:3}},
    {...hollow,opening:{width:1,height:2,sill:0}},{...hollow,opening:{width:1,height:2,offset:1.5}},
    {kind:'lathe',opening:{width:1,height:1}},{kind:'sphere',wall:.1}]){
    assert.ok(checkSolid(spec));
  }
});

test('sweep interpolates every section and the helix preserves its radius and cap winding',()=>{
  const profile=[[0,0,0,0],[0,2,0,.2],[1,3,1,.4],[3,2,3,.12],[4,2,4,0]];
  for(const era of ['ps1','ps2']){
    const curved=inspect({kind:'sweep',profile},era);
    const n=era==='ps1'?6:8,steps=era==='ps1'?2:4;
    for(const [j,[x,y,z,r]] of profile.entries()){
      const start=j*steps*(n+1)-(j>0?1:0);
      for(const v of curved.vertices.slice(start,start+n))
        assert.ok(Math.abs(Math.hypot(v[0]-x,v[1]-y,v[2]-z)-r)<1e-6);
    }
    for(const turns of [-4,-.37,.25,2.25,4]){
      const coil={kind:'coil',size:[4,8,3],turns,radius:.35,taper:0};
      const {vertices}=inspect(coil,era);
      assert.deepEqual(vertices[0],[0,0,1.5]);
      assert.ok(vertices.some(p=>Math.abs(p[0]-2*Math.sin(turns*Math.PI*2))<1e-6&&
        Math.abs(p[1]-8)<1e-6&&Math.abs(p[2]-1.5*Math.cos(turns*Math.PI*2))<1e-6));
      inspect({...coil,taper:1},era);
    }
    inspect({kind:'sweep',profile:Array.from({length:16},(_,i)=>[i*.9,2*Math.sin(.33*i),i*.5,.135])},era);
  }
});

test('sweep rejects coincident stations and internal tips, coils reject overlapping turns and malformed dimensions',()=>{
  const invalid=[
    {kind:'box',taper:0},{kind:'pipe',turns:2,profile:[[0,0,0],[0,1,1]]},
    ...[[[0,0,0,1],[0,0,0,2]],[[0,0,0,1],[0,1,0,0],[2,1,2,1]],
      [[0,0,0,1],[0,1,0,1],[0,0,0,1]],[[0,0,0,0],[0,1,0,0]],[[1,2,3],[2,3,4]]].map(profile=>({kind:'sweep',profile})),
    ...[{size:null},{size:[1,1,1],radius:1},{turns:0},{turns:5},{taper:-1},{taper:2},
      {size:[2,.5,2],radius:.26,turns:3},{profile:[[1,2],[3,4]]}].map(m=>({kind:'coil',size:[2,4,2],...m}))];
  for(const spec of invalid){
    assert.ok(checkSolid(spec),JSON.stringify(spec));
    assert.throws(()=>solidMesh(spec),RangeError);
  }
});

test('underside paint follows local gravity without rotating a swept surface',()=>{
  const helix=Array.from({length:16},(_,i)=>[Math.sin(i*.94)*4,i*1.22,Math.cos(i*.94)*4,.65+i*.01]);
  for(const low of [true,false]){
    const frames=sweepFrames(helix,low),samples=undersideCurve(helix,low);
    const plain={kind:'sweep',profile:helix};
    assert.deepEqual(solidMesh(plain,low?'ps1':'ps2'),
      solidMesh({...plain,trim:'#abc'},low?'ps1':'ps2'));
    for(const [i,{u,v,axis}] of frames.entries()){
      const a=bandSample(samples,samples[i][0])*2*Math.PI;
      const dir=v.clone().multiplyScalar(Math.cos(a)).addScaledVector(u,-Math.sin(a));
      const gravity=new Vector3(0,-1,0).addScaledVector(axis,axis.y).normalize();
      assert.ok(dir.dot(gravity)>.999);
    }
    const vertical=undersideCurve([[0,0,0,.1],[0,2,0,.1],[0,4,.02,.1]],low);
    assert.ok(vertical.flat().every(Number.isFinite));
    assert.equal(bandSample(null,.5),0);
    assert.ok(bandSample([[0,.97],[1,1.05]],.5)<.05);
  }
});

test('printed loft end caps use the size of the end rather than the whole map',()=>{
  const spec={kind:'loft',profile:[[-1,1,.65,0],[0,1.21,.93,.1],[2,.36,.25,0]]};
  const base=solidMesh(spec,'ps2');
  const painted=solidMesh({...spec,finish:{pattern:'scale'}},'ps2');
  assert.deepEqual(painted.vertices,base.vertices);
  assert.deepEqual(painted.faces,base.faces);
  const end=painted.uvs.slice(-12).map(v=>v[0]);
  assert.ok(Math.max(...end)-Math.min(...end)<.14);
});
