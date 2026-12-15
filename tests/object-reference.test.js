import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { compile, matchReference, renderViews, revise } from '../object-api.js';
import { radioDesign, radioReference } from './fixtures/object-bridge.js';

test('front rectangles produce a small, reversible proposal without shifting a bystander or removing a gap',()=>{
  const original=structuredClone(radioDesign);
  const assessment=matchReference(radioDesign,radioReference);
  assert.ok(assessment.ok && assessment.score<0.6 && assessment.proposal?.score>0.99999, JSON.stringify(assessment));
  assert.deepEqual(assessment.issues.map(i=>i.piece),['speaker','dial']);
  assert.ok(assessment.issues.every(i=>i.code==='REFERENCE_MISMATCH' && i.measure.value>0.02));
  assert.deepEqual(original,radioDesign);
  const applied=revise(radioDesign,assessment.proposal.patch);
  assert.ok(applied.ok);
  const [body,speaker,dial,brand]=applied.design.parts;
  assert.deepEqual(body,original.parts[0]);
  assert.deepEqual(brand,original.parts[3]);
  assert.deepEqual(speaker.size,[1.4,1.4,0.09]);
  assert.deepEqual(speaker.at,[-1,0,0]);
  assert.deepEqual(dial.size,[1.6,0.5,0.13]);
  assert.deepEqual(dial.at,[0.9,0.45,0]);
  assert.equal(dial.attach.gap,0.02);
  const before=compile(original),after=compile(applied.design);
  for (const i of [0,3]) assert.deepEqual(after.pieces[i],before.pieces[i]);
  const check=matchReference(after.design,radioReference);
  assert.deepEqual(check.issues,[]);
  assert.equal(check.proposal,undefined);
});

test('match profile is viewed from +X, back from -Z, and the mounting normal stays constrained',()=>{
  const input={name:'cabinet', parts:[
    {name:'body',shape:'box',size:[4,2,2]},
    {name:'plate',shape:'box',size:[.2,.9,.7],attach:{to:'body',face:'right',align:[1,-1],gap:.05}},
  ]};
  const reference={anchor:'body',views:{
    profile:{body:[0,0,200,200],plate:[20,20,80,70]},
    back:{body:[100,0,500,200],plate:[75,20,95,70]},
  }};
  const fit=matchReference(input,reference);
  assert.ok(fit.proposal?.score>.999,JSON.stringify(fit));
  const result=revise(input,fit.proposal.patch);
  assert.deepEqual(result.design.parts[1].size,[.2,.5,.6]);
  assert.deepEqual(result.design.parts[1].attach,input.parts[1].attach);
  assert.deepEqual(result.design.parts[1].at,[0,1.3,-.2]);
  assert.deepEqual(matchReference(result.design,reference).issues,[]);
  const conflict=structuredClone(reference);
  conflict.views.back.plate=[75,80,95,130];
  const rejected=matchReference(input,conflict);
  assert.equal(rejected.proposal,undefined);
  assert.equal(rejected.issues[0].code,'REFERENCE_CONFLICT');
});

test('matching handles components turned onto their side, respects missing axes and vetoes dependent movement',()=>{
  const design={name:'wheel',parts:[
    {name:'body',shape:'box',size:[2,2,4]},
    {name:'wheel',use:'wheel',attach:{to:'body',face:'right',self:'back'}},
  ]};
  const observations={anchor:'body',views:{profile:{body:[0,0,400,200],wheel:[30,30,170,170]}}};
  const first=matchReference(design,observations);
  assert.ok(first.proposal?.score>.999,JSON.stringify(first));
  const next=revise(design,first.proposal.patch);
  const ls=next.layout[1].size;
  assert.ok(ls[0]<1 && ls[1]===1.4 && ls[2]===1.4);
  assert.deepEqual(matchReference(next.design,observations).issues,[]);
  design.parts.push({name:'pad',shape:'box',size:[.1,.2,.2],attach:{to:'wheel',face:'right'}});
  const locked=matchReference(design,observations);
  assert.equal(locked.proposal,undefined);
  assert.equal(locked.issues[0].code,'REFERENCE_MISMATCH');
});

test('reference boxes are bounded data and the bridge changes its current design only after explicit revision',()=>{
  const wrong=[
    {anchor:'missing',views:{}},
    {anchor:'body',views:{front:{body:[0,0,100,100],dial:[.5,.5,.1,.4]}}},
    {anchor:'body',views:{front:{body:[0,0,100,100],dial:[1,1,1,1]}}},
    {anchor:'body',views:{front:{body:[0,0,100,100]}}},
    {anchor:'body',views:{'three-quarter':radioReference.views.front}},
    {...radioReference,tolerance:-0.1},
    {...radioReference,image:'https://invalid.example/photo.png'},
  ];
  for (const options of wrong) {
    const out=matchReference(radioDesign,options);
    assert.equal(out.ok,false);
    assert.ok(out.issues[0].path.startsWith('/options'));
  }
  const score=matchReference(radioDesign,radioReference);
  const messages=[
    {op:'compile',design:radioDesign,keep:true,compact:true},
    {op:'matchReference',options:radioReference,keep:true},
    {op:'inspect',compact:true,options:{parts:['speaker']}},
    {op:'revise',patch:score.proposal.patch,compact:true,keep:true},
    {op:'matchReference',options:radioReference},
  ];
  const input=messages.map((m)=>JSON.stringify({version:1,...m})).join('\n');
  const results=execFileSync(process.execPath,['scripts/object-bridge.mjs'],{input,encoding:'utf8'}).trim().split('\n').map((line)=>JSON.parse(line));
  assert.equal(results[1].score,score.score);
  assert.deepEqual(results[2].focus[0].part,radioDesign.parts[1]);
  assert.ok(results[4].score>.999);
});

test('a different rendered reference can guide a fit using only its segmentation rectangles',()=>{
  const desired=structuredClone(radioDesign);
  Object.assign(desired.parts[1],{size:[1.65,1.3,0.09],at:[-.93,.06,0]});
  Object.assign(desired.parts[2],{size:[1.1,.55,.13],at:[1.05,.34,0]});
  const photo=renderViews(desired,{width:480,height:260,views:['front'],mask:true}).views[0];
  const front=Object.fromEntries(photo.visibility.filter((r)=>r.piece!=='brand').map(({piece,bounds:[x,y,u,v]})=>
    [piece,[x,y,u+1,v+1]]));
  const options={anchor:'body',views:{front},tolerance:.01};
  const fit=matchReference(radioDesign,options);
  assert.ok(fit.proposal?.score>.99,JSON.stringify(fit));
  const corrected=revise(radioDesign,fit.proposal.patch);
  const output=renderViews(corrected.design,{width:480,height:260,views:['front'],mask:true}).views[0];
  for (const [i,row] of photo.visibility.entries())
    assert.ok(output.visibility[i].bounds.every((v,k)=>Math.abs(v-row.bounds[k])<=1));
});

test('a correction cannot shift the pivot of an unrelated moving object',()=>{
  const input={...radioDesign,motion:{kind:'spin',axis:'z',target:'brand',pivot:'speaker',seconds:2}};
  const options={anchor:'body',views:{front:{body:[0,0,400,200],speaker:[20,20,180,180]}}};
  assert.ok(matchReference(radioDesign,options).proposal);
  const locked=matchReference(input,options);
  assert.equal(locked.proposal,undefined);
  assert.equal(locked.issues[0].piece,'speaker');
});
