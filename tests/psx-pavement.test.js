import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validatePlacement } from '../server/agent/scene-profile.js';
import { compileObject } from '../src/modules/objects/object-design.js';
import { makeStreetPavement } from '../src/modules/objects/psx-pavement.js';

const street = {
  side:-1, roadWidth:10.8, walkWidth:2.5, length:81, seed:42,
  accent:'#ee3388', lit:true, wet:true, style:'market',
};
const close = (a,b) => assert.ok(Math.abs(a-b)<1e-8, a+' != '+b);

test('both pavements fit one editable group and stay outside vehicle lanes',()=>{
  for (const style of ['arcade','market','hotel','garage','office']) {
    for (const length of [52,70,81,88]) {
      const roadWidth=length===52 ? 9 : 13;
      const walkWidth=length===52 ? 1.8 : 3;
      const parts=[-1,1].flatMap(side=>{
        const row=makeStreetPavement({...street,style,length,side,roadWidth,walkWidth,seed:0xffffffff});
        assert.ok(row.length<=48);
        for (const p of row) {
          assert.ok(!Object.values(p).some(value=>value==null));
          if (p.texture==='glow' || p.at[1]-p.size[1]/2>4) continue;
          const half=p.size[p.rotation?.[1] ? 2 : 0]/2;
          assert.ok(p.at[0]*side-half>=roadWidth/2-1e-8);
          assert.ok(p.at[0]*side+half<=roadWidth/2+walkWidth+1e-8);
        }
        return row;
      });
      validatePlacement({name:'Street',parts});
      if (length===81) {
        const recipe=parts.map(({shape,at,size,color,rotation},i)=>({
          name:'part_'+i,shape,at,size,color,...(rotation?{rotation}:{}),
        }));
        assert.equal(compileObject({name:'Street',parts:recipe}).pieces.length,parts.length);
      }
    }
  }
});

test('rails start and end on uprights, and the wires meet the lamp posts',()=>{
  const parts=makeStreetPavement(street);
  const rails=parts.filter(p=>p.at[1]>.13 && p.size[2]>4 && p.size[0]<.1 && !p.rotation);
  assert.equal(rails.length,4);
  for (const {at:[x,y,z],size} of rails) {
    for (const end of [z-size[2]/2,z+size[2]/2]) {
      const upright=parts.find(p=>p.at[0]===x && Math.abs(p.at[2]-end)<1e-8);
      close(upright.at[1]-upright.size[1]/2,.13);
      assert.ok(upright.at[1]+upright.size[1]/2>=y-1e-8);
    }
  }
  const wires=parts.filter(p=>p.rotation?.[0]);
  assert.equal(wires.length,4);
  for(const p of wires) {
    const theta=p.rotation[0]*Math.PI/180;
    const start=p.at[2]-Math.sign(theta)*Math.cos(theta)*p.size[2]/2;
    const pole=parts.find(q=>q.shape==='cylinder' && Math.abs(q.at[2]-start)<1e-8);
    close(pole.at[0],p.at[0]);
    const dy=Math.abs(Math.sin(theta))*p.size[2]/2;
    assert.ok(p.at[1]+dy<=pole.at[1]+pole.size[1]/2);
    assert.ok(p.at[1]-dy>6.3);
  }
});

test('seeded details repeat, wet asphalt stretches the light and daylight disables halos',()=>{
  const row=makeStreetPavement(street);
  assert.deepEqual(row,makeStreetPavement(street));
  assert.notDeepEqual(row,makeStreetPavement({...street,seed:1}));
  const pools=parts=>parts.filter(p=>p.texture==='glow' && p.at[1]<.1);
  const dry=pools(makeStreetPavement({...street,wet:false}));
  assert.equal(dry.length,3);
  assert.equal(pools(row).length,3);
  for(const [i,p] of pools(row).entries()) assert.ok(p.size[2]>dry[i].size[2]);
  const day=makeStreetPavement({...street,lit:false});
  assert.ok(day.every(p=>p.texture!=='glow' && p.material!=='Basic'));
  assert.equal(day.filter(p=>p.shape==='cylinder').length,3);
});
