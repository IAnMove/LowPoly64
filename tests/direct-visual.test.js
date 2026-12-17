import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { prepareDirect } from '../src/modules/agent/deepseek-plan.js';
import { reviewSource, reviewInstructions, revisedInput } from '../src/modules/agent/direct-review.js';
import { regression } from '../src/modules/agent/direct-fit.js';
import { reconnectReview } from '../src/modules/agent/direct-remount.js';
import { compileWorkshop } from '../src/modules/objects/workshop.js';
import { compile, exportGLB } from '../object-api.js';

test('moving an absolute connector or swept path translates its endpoints without changing thickness',()=>{
  const plan=compileWorkshop([
    'bar=rod(0,0,0,.4,1,.2,.04) | move(.3,.1,-.2)',
    'rail=beam(.5,.2,0,.5,.5,.1,.1) | move(0,.3,1)',
    'wire=curve(.075,.2,.3,.2,.4,.7,.1) | move(-.2,.7,1)',
    'pipe=tube(.02,0,0,0,.24,.1,.4,.3,.18) | move(1,0,0)',
  ].join('\n'));
  const [bar,rail,wire,pipe]=plan.parts;
  assert.deepEqual(bar.from,[.3,.1,-.2]);
  assert.deepEqual(bar.to,[.7,1.1,0]);
  assert.equal(bar.width,.04);
  assert.deepEqual(rail.from,[.5,.5,1]);
  assert.deepEqual(rail.to,[.5,.8,1.1]);
  assert.deepEqual(wire.path[0],[0,1,1.2,.075]);
  assert.deepEqual(pipe.path,[[1,0,0,.24],[1.1,.4,.3,.18]]);
  assert.ok(exportGLB(plan).ok);
  assert.throws(()=>compileWorkshop('a=box(1)\nb=box(1) | at(3,0,0)\ntie=rod(a,right,b,left,.2) | move(0,.1,0)'),/endpoints/);
});

test('bands and surface strokes inherit an identical parent delta once in either edit order',()=>{
  const program='shell=box(1)\nseam=stroke(shell,.03,-.3,0,.3,0)\nrim=band(shell,.3,.45)';
  const initial=prepareDirect('object',{program});
  const source=reviewSource(initial), corrections=[];
  const edited=revisedInput(source,{edits:['seam | move(0, .200,0)','shell | move(0,.2,0)','rim | move(0,.2,0)']},corrections);
  assert.equal(corrections.length,2);
  assert.equal(edited.program.match(/move\(/g).length,1);
  const fitted=prepareDirect('object',edited);
  assert.equal(compile(fitted.design).pieceCount,3);
  assert.deepEqual(fitted.design.parts[0].at,[0,.2,0]);
  for (const move of ['move(0,.21,0)','move(0, .2,0) | paint(#001122)','move(0,width,0)']) {
    assert.throws(()=>prepareDirect('object',revisedInput(source,{edits:['shell | move(0,.2,0)','seam | '+move]})));
  }
  assert.throws(()=>revisedInput(source,{edits:['shell | move(0,.2,0)','seam | move(0,.2,0)'],remove:['seam']}));
});

test('revision recovers an attachment from the old mount, with the new face and in-plane location',()=>{
  const start='base=box(1)\nbead=sphere(.18) | top(base)';
  const first=prepareDirect('object',{program:start});
  const absolute=(x,y,z,body='base=box(1)')=>prepareDirect('object',{program:body+'\nbead=sphere(.18) | at('+[x,y,z]+')'});
  const loose=absolute(.2,.15,.65), changes=[];
  assert.equal(loose.unattached.meshes,1);
  const fixed=reconnectReview(first,loose,changes);
  assert.equal(fixed.design.parts[1].attach.to,'base');
  assert.equal(fixed.design.parts[1].attach.face,'front');
  assert.ok(fixed.design.parts[1].attach.surface);
  assert.equal(fixed.unattached,undefined);
  assert.equal(changes.length,1);
  const {center}=compile(fixed.design).layout[1];
  assert.ok(Math.abs(center[0]-.2)<1e-5 && Math.abs(center[1]-.15)<1e-5);
  assert.deepEqual(prepareDirect('object',{program:fixed.program}).design,fixed.design);
  assert.deepEqual(fixed.original,loose.design);
  const intentional=prepareDirect('object',{program:start+' | gap(.04)'});
  assert.equal(reconnectReview(intentional,loose),loose);
  const free=prepareDirect('object',{program:'base=box(1)\nbead=sphere(.18) | at(0,.59,0)'});
  assert.equal(reconnectReview(free,loose),loose);
  for(const other of [absolute(0,0,.8), absolute(.53,.53,.6),absolute(0,0,.65,'base=box(.9,1,1)')])
    assert.equal(reconnectReview(first,other),other);
});

test('the pointed Flash trial keeps the existing pieces and fixes only the measurable attachment errors',()=>{
  const {frog}=JSON.parse(readFileSync(new URL('../src/data/psx/flash-assemblies.json',import.meta.url)));
  const before=prepareDirect(frog.profile,frog.reply), source=reviewSource(before);
  const changes=[], edits=structuredClone(frog.review.reply);
  assert.match(reviewInstructions(frog.profile,source,true),/Do not remove/);
  const unprotected=revisedInput(source,edits);
  assert.doesNotMatch(unprotected.program,/smile=/);
  const raw=prepareDirect(frog.profile,revisedInput(source,edits,changes,true));
  assert.equal(raw.unattached.meshes,6);
  assert.match(regression(before,raw),/grupos/);
  const result=reconnectReview(before,raw,changes);
  assert.equal(regression(before,result),undefined);
  assert.equal(result.unattached,undefined);
  assert.equal(result.warnings.length,0);
  assert.equal(result.design.parts.find(p=>p.name==='eyeR').attach.to,'head');
  assert.match(result.program,/smile=stroke/);
  assert.match(result.program,/cheek=sphere/);
  assert.equal(changes.length,4);
  assert.ok(exportGLB(result.design).ok);
  assert.deepEqual(prepareDirect(frog.profile,reviewSource(result)).design,result.design);
  assert.deepEqual(frog.review.reply,edits);
  assert.throws(()=>revisedInput(source,{remove:['unknown']},[],true));
});
