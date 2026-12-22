import test from 'node:test';
import assert from 'node:assert/strict';
import { figure, figureGuide, skinGLB } from '../object-api.js';
import { figureKeys } from '../src/modules/objects/figure-plan.js';
import { buildSkinGLB } from '../src/modules/objects/object-skin.js';
import { fieldGrid, near, signedField } from '../src/modules/objects/skin-field.js';
import { findEyes } from '../src/modules/objects/skin-sculpt.js';
import { neighbourPlans } from '../src/modules/playable/hero.js';

const [captain,mage]=neighbourPlans(true),built=plan=>{const r=figure(plan);assert.equal(r.ok,true,JSON.stringify(r.issues));return r;};
const cache=new Map(),skin=(plan,look)=>{
  const key=JSON.stringify([plan,look]);
  if(!cache.has(key)){const r=built(plan);cache.set(key,buildSkinGLB(r.design,{joints:r.joints,look}));}
  return cache.get(key);
};
function read(bytes){
  const glb=Buffer.from(bytes.buffer,bytes.byteOffset,bytes.byteLength),json=glb.readUInt32LE(12),doc=JSON.parse(glb.subarray(20,20+json)),start=28+json;
  const data=id=>{
    const a=doc.accessors[id],v=doc.bufferViews[a.bufferView],n={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16}[a.type],[size,get]={5121:[1,'readUInt8'],5123:[2,'readUInt16LE'],5125:[4,'readUInt32LE'],5126:[4,'readFloatLE']}[a.componentType];
    return Array.from({length:a.count},(_,i)=>Array.from({length:n},(_,k)=>glb[get](start+v.byteOffset+(a.byteOffset??0)+(i*n+k)*size)));
  };
  return {doc,data,primitive:doc.meshes[0].primitives[0]};
}

test('each console keeps its own budget, and PS3 adds relief and shine',()=>{
  for(const [look,most,size,maps] of [['psx',900,256,1],['ps2',2800,512,1],['ps3',9000,1024,3]]){
    const r=skin(captain,look),{doc,data,primitive}=read(r.glb);
    assert.ok(r.stats.triangles<=most&&r.stats.triangles>most*.6,look+' '+r.stats.triangles);
    assert.equal(r.stats.texture,size);
    assert.equal(doc.images.length,maps);
    assert.equal(doc.samplers[0].magFilter,look==='psx'?9728:9729);
    const material=doc.materials[0],{TANGENT:tangent,NORMAL:normal}=primitive.attributes;
    assert.equal(!!material.normalTexture,look==='ps3');
    assert.equal(tangent!==undefined,look==='ps3');
    if(tangent===undefined)continue;
    const n=data(normal);
    data(tangent).forEach((t,i)=>{
      assert.ok(Math.abs(Math.hypot(...t.slice(0,3))-1)<1e-3&&Math.abs(t[3])===1);
      assert.ok(Math.abs(t[0]*n[i][0]+t[1]*n[i][1]+t[2]*n[i][2])<.02);
    });
  }
});

test('eyes blink and the mouth moves in steps, and both patches rest out of sight',()=>{
  const {doc,data}=read(skin(captain,'psx').glb),id=name=>doc.nodes.findIndex(n=>n.name===name);
  const steps=(clip,bone)=>{
    const a=doc.animations.find(x=>x.name===clip),c=a.channels.find(x=>x.target.node===id(bone)&&a.samplers[x.sampler].interpolation==='STEP');
    return c&&data(a.samplers[c.sampler].output).map(v=>Math.hypot(...v.map((x,k)=>x-doc.nodes[id(bone)].translation[k])));
  };
  for(const [clip,bone] of [['idle','blink_left'],['idle','blink_right'],['talk','talk']]){
    const away=steps(clip,bone);
    assert.ok(away,clip+' '+bone);
    // At rest the patch is inside the head. Shown, it comes to the surface.
    assert.ok(away.some(d=>d<1e-5)&&away.some(d=>d>.01),clip+' '+away);
  }
  assert.equal(steps('walk','talk')?.some(d=>d>.01)??false,false);
});

test('no texel of the atlas is shared by two triangles',()=>{
  const {data,primitive}=read(skin(mage,'ps2').glb),uv=data(primitive.attributes.TEXCOORD_0),index=data(primitive.indices).flat(),S=512,own=new Int32Array(S*S).fill(-1);
  let used=0,twice=0;
  for(let t=0;t<index.length;t+=3){
    const [a,b,c]=[0,1,2].map(k=>uv[index[t+k]].map(v=>v*S)),area=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
    if(Math.abs(area)<1e-9)continue;
    for(let y=Math.floor(Math.min(a[1],b[1],c[1]));y<=Math.max(a[1],b[1],c[1]);y++)for(let x=Math.floor(Math.min(a[0],b[0],c[0]));x<=Math.max(a[0],b[0],c[0]);x++){
      const px=x+.5,py=y+.5,u=((b[0]-px)*(c[1]-py)-(b[1]-py)*(c[0]-px))/area,v=((c[0]-px)*(a[1]-py)-(c[1]-py)*(a[0]-px))/area;
      if(u<1e-6||v<1e-6||u+v>1-1e-6)continue;
      used++;if(own[y*S+x]>=0)twice++;own[y*S+x]=t;
    }
  }
  assert.ok(used>S*S*.3,'the atlas is well used: '+used);
  assert.ok(twice<used*5e-4,twice+' of '+used);
});

test('the words of the prompt are the words that the program reads',()=>{
  const body=['trunk #446688 40x32x28','head #D9A074 34x34x32','legs #333344 28x12','arms #446688 34x10 down cuff #D9B24A'],guide=figureGuide('a test');
  for(const key of figureKeys)assert.ok(guide.includes('"'+key+' ')||guide.includes(key+' ')||key.startsWith('arm'),key+' is in the guide');
  const choices={hair:['short','long','spiky','bun','ponytail','pigtails'],eyes:['calm','wide','sleepy','angry','happy','sad'],mouth:['smile','open','frown'],ears:['point','round','long']};
  for(const [key,list] of Object.entries(choices))for(const word of list){
    assert.ok(guide.includes(word),word+' is offered');
    built({figure:[...body,key+' #AA7744 8 '+word]});
  }
  built({figure:[...body,'beard #332211 14','collar #ffffff 5','belt #332211 5 buckle #D9B24A','skirt #883344 24x52','cape #442266 60x44','pads #9AA4AF:metal 15']});
  assert.equal(figure({figure:['trunk #446688 40x32x28','hair #AA7744 8 short']}).ok,false,'hair needs a head');
});

test('what a character says travels inside its file',()=>{
  assert.deepEqual(read(skin(captain,'psx').glb).doc.scenes[0].extras.says,captain.figure.filter(l=>l.startsWith('say ')).map(l=>l.slice(4)));
  assert.equal(figure({figure:['trunk #446688 40x32x28',...Array(7).fill('say hola')]}).ok,false);
  assert.equal(figure({figure:['trunk #446688 40x32x28','say '+'a'.repeat(161)]}).ok,false);
  const plain=built({figure:['trunk #446688 40x32x28','legs #333344 28x12']});
  // The silent one only carries the colours of its design, for the visual styles.
  assert.deepEqual(read(skinGLB(plain.design,{joints:plain.joints}).glb).doc.scenes[0].extras,{colours:['#446688','#333344']});
});

test('an eye whose pupil covers it is read as an eye, whatever its parts are called',()=>{
  const ball=(name,color,y,z,size)=>[1,-1].map(side=>({name:name+(side>0?'A':'B'),id:name+side,part:{shape:'sphere'},color,volume:size**3/2,lo:[side*.2-size/2,y-size/2,z-size/2],hi:[side*.2+size/2,y+size/2,z+size/2]}));
  const body={part:{shape:'loft'},color:[200,180,150],volume:1,lo:[-.5,0,-.4],hi:[.5,2,.4]};
  const {eyes,hide}=findEyes([body,...ball('q',[22,56,74],1.6,.4,.24),...ball('w',[255,217,77],1.6,.48,.26)]);
  assert.equal(eyes.length,2);
  for(const e of eyes){assert.deepEqual(e.piece.color,[255,217,77]);assert.deepEqual(e.inner.color,[22,56,74]);assert.ok(e.look[2]>.9&&hide.has(e.inner));}
  // Two cheeks of one colour are not eyes.
  assert.equal(findEyes([body,...ball('q',[244,166,160],1.6,.4,.24)]).eyes.length,0);
});

test('the distance field of a box matches the exact distance near its surface',()=>{
  const h=[.3,.2,.25],quad=(a,b,c,d)=>[...a,...b,...c,...a,...c,...d],tris=[];
  for(let a=0;a<3;a++)for(const s of [1,-1]){
    const b=(a+1)%3,c=(a+2)%3,p=(u,v)=>{const q=[0,0,0];q[a]=s*h[a];q[b]=u*h[b];q[c]=v*h[c];return q;};
    tris.push(...s>0?quad(p(-1,-1),p(1,-1),p(1,1),p(-1,1)):quad(p(-1,-1),p(-1,1),p(1,1),p(1,-1)));
  }
  const piece={tris:Float64Array.from(tris),lo:h.map(v=>-v),hi:h},grid=fieldGrid([piece],48),{size}=grid,field=signedField(grid,piece,.08);
  const exact=p=>{const q=p.map((v,a)=>Math.abs(v)-h[a]);return Math.hypot(...q.map(v=>Math.max(0,v)))+Math.min(0,Math.max(...q));};
  let worst=0,count=0;
  for(let x=-.36;x<=.36;x+=.047)for(let y=-.26;y<=.26;y+=.043)for(let z=-.31;z<=.31;z+=.041){
    const want=exact([x,y,z]);if(Math.abs(want)>.05)continue;
    count++;worst=Math.max(worst,Math.abs(near(grid,field,x,y,z)-want));
  }
  assert.ok(count>200);
  assert.ok(worst<size*.6,String(worst));
});
