// Offline receipts for the clean editor used by scripts/test-flash-mcp.mjs.
// Only inspect recorded results. Never execute commands in a run or load GLB URIs.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { Matrix3, Matrix4, Quaternion, Vector3 } from 'three';
import { applySetChanges } from '../server/agent/set-drafts.js';

const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const round=n=>+n.toFixed(5);
const amount=n=>Number.isSafeInteger(n)&&n>=0?n:0;

// A closed quaternion track can describe either a full revolution or a
// back-and-forth swing. Measure signed steps around the first real axis.
export function rotationSummary(quaternions){
  let first,previous,axis,net=0,total=0,reverse=0,wobble=0,largest=0;
  if(!quaternions.length)throw Error('Empty rotation track');
  for(const entry of quaternions){
    if(entry.length!==4||!entry.every(Number.isFinite))throw Error('Invalid quaternion');
    const q=new Quaternion(...entry);
    if(Math.abs(q.length()-1)>.001)throw Error('Expected unit quaternion');
    q.normalize();
    if(!previous){first=previous=q;continue;}
    const change=q.clone().multiply(previous.clone().invert());
    previous=q;
    const direction=new Vector3(change.x,change.y,change.z);
    const length=direction.length();
    if(length<1e-8)continue;
    direction.multiplyScalar((change.w<0?-1:1)/length);
    axis??=direction.clone();
    const dot=direction.dot(axis);
    const step=2*Math.atan2(length,Math.abs(change.w))*180/Math.PI;
    largest=Math.max(largest,step);
    if(dot<0)reverse+=step;
    wobble=Math.max(wobble,Math.acos(Math.min(1,Math.abs(dot)))*180/Math.PI);
    total+=step;
    net+=step*dot;
  }
  const closure=first.angleTo(previous)*180/Math.PI;
  return {samples:quaternions.length,axis:axis?.toArray().map(round)??null,
    travelDeg:round(total),netDeg:round(Math.abs(net)),reverseDeg:round(reverse),
    largestStepDeg:round(largest),axisDriftDeg:round(wobble),closureDeg:round(closure),
    fullTurn:Math.abs(Math.abs(net)-360)<.1&&reverse<.01&&closure<.1&&wobble<.1&&largest<90};
}

// Translation channels use metres relative to the parent. Recover the
// static parent basis, including mirrors and nested scales. A moving or
// ambiguous parent cannot certify a world path from this channel alone.
function positionFrame(scene,anim){
  const parents=new Map(),moving=new Set(anim.channels.map(c=>c.target.node));
  for(const [id,n] of scene.nodes.entries())for(const child of n.children??[]){
    if(parents.has(child))throw Error('Ambiguous GLB hierarchy');
    parents.set(child,id);
  }
  return index=>{
    const transform=new Matrix4(),seen=new Set([index]);
    while(parents.has(index)){
      index=parents.get(index);
      if(seen.has(index))throw Error('Cyclic GLB hierarchy');
      seen.add(index);
      if(moving.has(index))return null;
      const n=scene.nodes[index];
      const m=n.matrix?new Matrix4().fromArray(n.matrix):
        new Matrix4().compose(new Vector3(),new Quaternion(...(n.rotation??[])),new Vector3(...(n.scale??[1,1,1])));
      transform.premultiply(m);
    }
    if(!transform.elements.every(Number.isFinite))throw Error('Invalid GLB transform');
    return new Matrix3().setFromMatrix4(transform);
  };
}

function displacementSummary(keys,frame){
  if(keys.some(values=>!values.every(Number.isFinite)))throw Error('Invalid translation data');
  const rest=new Vector3(...keys[0]);
  const path=keys.map(v=>{
    const p=new Vector3(...v).sub(rest);
    return frame?p.applyMatrix3(frame):p;
  });
  const furthest=path.reduce((a,b)=>a.lengthSq()>b.lengthSq()?a:b);
  const direction=furthest.clone().normalize();
  let length=0,drift=0;
  for(let i=1;i<path.length;i++){
    length+=path[i].distanceTo(path[i-1]);
    drift=Math.max(drift,path[i].clone().addScaledVector(direction,-path[i].dot(direction)).length());
  }
  if(![length,drift].every(Number.isFinite))throw Error('Invalid displacement');
  return {samples:path.length,space:frame?'world':'parent',by:furthest.toArray().map(round),
    reachM:round(furthest.length()),travelM:round(length),closureM:round(path.at(-1).length()),lateralM:round(drift)};
}

export function glbMotion(bytes){
  return glbChannels(bytes,'rotation').sort((a,b)=>b.travelDeg-a.travelDeg);
}

export function glbTranslations(bytes){
  return glbChannels(bytes,'translation').sort((a,b)=>b.reachM-a.reachM);
}

// Scope is deliberately limited to embedded float LINEAR tracks exported
// by this editor. An unsupported track must not count as a successful loop.
function glbChannels(bytes,property){
  if(bytes.length<28||bytes.toString('ascii',0,4)!=='glTF'||bytes.readUInt32LE(4)!==2||
      bytes.readUInt32LE(8)!==bytes.length||bytes.toString('ascii',16,20)!=='JSON')throw Error('Invalid GLB');
  const end=20+bytes.readUInt32LE(12);
  const scene=JSON.parse(bytes.toString('utf8',20,end));
  if(scene.buffers?.some(o=>o.uri!=null)||scene.images?.some(o=>o.uri!=null))
    throw Error('Expected embedded GLB');
  const tracks=[];
  if(!scene.animations?.length)return tracks;
  const start=end+8;
  if(start>bytes.length||bytes.readUInt32LE(end+4)!==0x004e4942||start+bytes.readUInt32LE(end)!==bytes.length)
    throw Error('Missing GLB binary data');
  function values(id,dim){
    const a=scene.accessors[id],v=scene.bufferViews[a.bufferView];
    const stride=v.byteStride??4*dim,offset=a.byteOffset??0,base=v.byteOffset??0;
    if(v.buffer!==0||a.sparse||a.componentType!==5126||a.type!==(dim===1?'SCALAR':'VEC'+dim)||
      ![stride,base,offset,v.byteLength,a.count].every(n=>Number.isSafeInteger(n)&&n>=0)||
      stride<dim*4||a.count<1||a.count>10000||base+v.byteLength>bytes.length-start||
      offset+stride*(a.count-1)+dim*4>v.byteLength)throw Error('Unsupported motion data');
    return Array.from({length:a.count},(_,i)=>Array.from({length:dim},(_,j)=>
      bytes.readFloatLE(start+base+offset+i*stride+j*4)));
  }
  const frames=new Map();
  for(const [clip,anim] of scene.animations.entries())for(const {target,sampler:index} of anim.channels){
    if(target.path!==property)continue;
    if(property==='translation'&&!frames.has(anim))frames.set(anim,positionFrame(scene,anim));
    const sampler=anim.samplers[index];
    if((sampler.interpolation??'LINEAR')!=='LINEAR')throw Error('Unsupported interpolation');
    const keys=values(sampler.output,property==='translation'?3:4),times=values(sampler.input,1).flat();
    if(times.length!==keys.length||!times.every((t,i)=>Number.isFinite(t)&&(i===0||t>times[i-1])))
      throw Error('Invalid key times');
    const summary=property==='translation'?displacementSummary(keys,frames.get(anim)(target.node)):rotationSummary(keys);
    tracks.push({clip,node:target.node,name:scene.nodes[target.node].name,
      seconds:round(times.at(-1)-times[0]),...summary});
  }
  return tracks;
}

// Compare the accepted plan with the sequence of model requests, without
// regenerating any objects. A malformed sparse edit did not replace its draft.
// Do not claim a match for an incomplete or ambiguous trace.
export function planSource(attempts,accepted){
  let plan,applied=0;
  if(!accepted)return 'none';
  for(const event of attempts){
    if(event.status==='error'&&event.error?.includes('"code":"INVALID_CORRECTION"'))continue;
    const input=event.input;
    if(!input||typeof input!=='object')return 'unverified';
    if(Object.hasOwn(input,'fix')){
      if(!plan||Object.keys(input).length!==1)return 'unverified';
      try{plan=applySetChanges(plan,input.fix?.changes);}catch{return 'unverified';}
      applied++;
    }else{
      plan=input;
      applied=0;
    }
    if(event.status==='completed'&&isDeepStrictEqual(accepted,plan))
      return applied?'patched':'direct';
  }
  return 'unverified';
}

export function evidence(dir){
  const read=file=>readFileSync(join(dir,file));
  const run=JSON.parse(read('run.json'));
  const calls=run.calls.filter(c=>c.name==='compose_set'&&c.ok);
  let trial;
  if(existsSync(join(dir,'trial.json'))){
    const bytes=read('trial.json'),t=JSON.parse(bytes);
    const matches=t.version===1&&t.tool?.name==='compose_set'&&t.sources&&
      ['model','profile','variant','prompt','started'].every(k=>typeof t[k]==='string'&&t[k]===run[k])&&
      Number.isSafeInteger(t.maxRejections)&&t.maxRejections>0&&
      digest(JSON.stringify(t.tool))===t.schemaHash&&digest(JSON.stringify(t.sources))===t.sourceHash;
    trial={matches:!!matches,hash:digest(bytes),schemaHash:t.schemaHash,sourceHash:t.sourceHash,maxRejections:t.maxRejections};
  }
  const attempts=run.events.filter(e=>e.type==='tool_use'&&e.tool==='retrovisor_compose_set');
  const tokens=run.events.filter(e=>e.type==='step_finish'&&e.tokens).map(e=>e.tokens);
  const sum=f=>tokens.reduce((n,t)=>n+amount(f(t)),0);
  const usage={input:sum(t=>t.input),output:sum(t=>t.output),reasoning:sum(t=>t.reasoning),
    cacheRead:sum(t=>t.cache?.read),cacheWrite:sum(t=>t.cache?.write),
    total:tokens.length&&tokens.every(t=>Number.isSafeInteger(t.total))?sum(t=>t.total):null};
  const hashes={};
  for(const file of ['run.json','scene.json','scene.glb','viewport.png'])
    if(existsSync(join(dir,file)))hashes[file]=digest(read(file));
  const tracks=hashes['scene.glb']?glbMotion(read('scene.glb')):[];
  const slide=calls[0]?.args?.slide;
  let translation;
  if(slide&&typeof slide.part==='string'&&hashes['scene.glb']){
    const channels=glbTranslations(read('scene.glb'));
    const matches=channels.filter(c=>c.name===slide.part||c.name===slide.part.split('/').at(-1));
    translation={tracks:channels.length,part:slide.part,match:matches.length===1?matches[0]:null};
  }
  const source=planSource(attempts,calls.length===1?calls[0].args:null);
  const status=run.exit===0&&!run.timeout&&!run.error&&!run.limited&&run.finished&&run.initialObjects===0&&run.connected&&
    run.profile==='set'&&calls.length===1&&run.stats?.meshes>0&&Object.keys(hashes).length===4&&
    !run.events.some(e=>e.type==='error')?'recorded':'incomplete';
  return {run:basename(dir),status,model:run.model,variant:run.variant,profile:run.profile,trial,
    prompt:run.prompt,initialObjects:run.initialObjects,usage,attempts:attempts.length,
    patches:attempts.filter(e=>e.input?.fix).length,accepted:calls.length,direct:source==='direct',source,
    stats:run.stats,hashes,rotationTracks:tracks.length,...(translation?{translation}:{}),
    turns:tracks.filter(t=>t.fullTurn),greatestTravel:tracks[0]??null};
}
// A receipt is local evidence, not a signature from the model provider.
export function checkReceipt(dir){
  if(!existsSync(join(dir,'evidence.json')))return null;
  const saved=JSON.parse(readFileSync(join(dir,'evidence.json'),'utf8'));
  const current=evidence(dir);
  const plan=join(dir,'plano.json');
  if(existsSync(plan))current.planHash=digest(readFileSync(plan));
  // A copied folder can be renamed while retaining exactly the same files.
  current.run=saved.run;
  return isDeepStrictEqual(saved,JSON.parse(JSON.stringify(current)));
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  if(!process.argv[2])throw Error('Pass one or more local test:flash output folders');
  const runs=process.argv.slice(2).map(dir=>({...evidence(dir),receiptMatches:checkReceipt(dir)}));
  console.log(JSON.stringify({sameRequest:runs.every(r=>['prompt','profile','model','variant'].every(k=>r[k]===runs[0][k])),runs},null,2));
}
