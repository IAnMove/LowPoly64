import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareDirect } from '../src/modules/agent/deepseek-plan.js';
import { readFileSync } from 'node:fs';
import { PerspectiveCamera, Vector3 } from 'three';
import { buildObject, disposeObject } from '../src/modules/objects/object-review.js';
import { focusPicker } from '../src/modules/agent/direct-focus.js';
import { supportChoices } from '../src/modules/agent/direct-support.js';
import { retainPrevious, reviewSource, reviewText, reviewInstructions, revisedInput } from '../src/modules/agent/direct-review.js';
import { compileWorkshop } from '../src/modules/objects/workshop.js';
import { compile, exportGLB } from '../object-api.js';
import { readDirectJSON } from '../src/modules/agent/direct-json.js';
import { regression } from '../src/modules/agent/direct-fit.js';
import { driveFrames } from '../src/modules/objects/object-motion.js';

const brief='A radio';
const plan=prepareDirect('object',{name:'Case',program:[
  'case=cuboid(2,1,.5) // private notes',
  'dial=box(.2) | front(case,0,.4) | paint(#F4DEAA)',
  'aerial=rod(.62,.5,0,.82,1,0,.03) | steel',
]});
const source=reviewSource(plan);

test('review text is a bounded sanitized source plan and a focus, excluding editor and account state',()=>{
  const text=reviewText({brief,source,endpoint:'https://example.invalid',key:'secret'},'More detail.');
  assert.deepEqual(JSON.parse(text),{request:brief,plan:source,focus:'More detail.'});
  assert.doesNotMatch(text,/private|secret|example\.invalid|vertices|__proto__/);
  assert.match(source.program,/case=box\(2,1,.5\)/);
  assert.ok(reviewInstructions('object',source).includes('edits'));
  assert.throws(()=>reviewText({brief,source},'sk-badcredential'));
  assert.throws(()=>reviewText({brief,source:{program:'a'.repeat(50000)}},''));
  const human=prepareDirect('actor',{face:'freckles',outfit:'knit'});
  assert.match(reviewInstructions('actor',reviewSource(human)),/face=/);
  const old=prepareDirect('set',{items:[{kind:'box',size:[1,1,1],x:0,z:0}]});
  const revised={...old.args,light:'dusk'};
  assert.deepEqual(revisedInput(reviewSource(old),revised),revised);
});

test('named visual revisions replace or append parts, preserve order and run through the whole compiler',()=>{
  const original=structuredClone(source);
  const result=revisedInput(source,{edits:[
    'dial=sphere(.17) | front(case,0,.4) | paint(#2383A1)',
    'dots=box(.12) | front(case,0,-.7) | row(4,x,.2)',
  ],remove:['aerial']});
  const next=prepareDirect('object',result);
  assert.deepEqual(next.design.parts.map(p=>p.name),['case','dial','dots']);
  assert.deepEqual(next.design.parts[0],plan.design.parts[0]);
  assert.equal(next.design.parts[1].color,'#2383A1');
  assert.equal(next.design.parts[2].repeat.count,4);
  assert.deepEqual(source,original);
  for(const delta of [
    {edits:['a=box(1)\nextra=ball(1)']},{edits:['a=box(1)','a=box(2)']},
    {edits:['a=box(1)'],url:'https://example.invalid'}, {edits:['a=box(1) // ...']},
    {edits:['dial=box(2)'],remove:['dial']}, {edits:['a=box(1)'],remove:['missing']},
    {edits:['style(works)']},{edits:['build(windmill)']},{edits:[]},{remove:['case']},
    {edits:['case=box(1) | on(dial)']},{edits:['case=box(146)']},{edits:['a=eval(b)']},
    {face:'gentle',outfit:'knit'},JSON.parse('{"__proto__":{},"edits":["a=box(1)"]}'),
  ]) assert.throws(()=>prepareDirect('object',revisedInput(source,delta)));
  const mod={name:'Nested',program:'module wheel\nx=box(1)\nend\nx=wheel()'};
  assert.throws(()=>revisedInput(mod,{edits:['x=box(1)']}));
  assert.deepEqual(revisedInput(mod,mod),mod);
});

test('a label and a reflection about the mounted part itself can be repaired from explicit local context',()=>{
  const edits=[];
  const r=prepareDirect('object',{program:[
    'base=bevel(2,1,.4)',
    'plaque=box(.5,.2,.04) | front(base) | print(badge,WAVE)',
    'foot=box(.16,.1,.16) | under(base,-.5,-.5) | mirror(x,foot)',
  ].join('\n')},edits);
  assert.equal(r.design.parts[1].print.text,'WAVE');
  assert.equal(r.design.parts[2].mirrorAbout,'base');
  assert.equal(edits.length,2);
  assert.throws(()=>prepareDirect('object',{program:'a=box(1) | at(3,0,0) | mirror(x,a)'}));
  assert.throws(()=>prepareDirect('object',{program:'a=box(1) | paint(#884433) | trim(#223344)'}));
});

test('independent periods use the shortest shared clip and keep the editor and GLB track limits',()=>{
  const program='a=box(1) | spin(5s,z)\nb=box(.5) | on(a) | spin(8s,y)';
  const r=compileWorkshop(program);
  assert.equal(r.motion.seconds,40);
  assert.equal(r.motion.cycles,8);
  assert.equal(r.motion.followers[0].cycles,5);
  const result=compile(r);
  assert.ok(result.ok);
  assert.ok(exportGLB(r).ok);
  for (const [i,joint] of result.joints.entries()) {
    assert.equal(joint.seconds/joint.cycles,[5,8][i]);
    const frames=driveFrames(joint);
    assert.ok(frames.length<=240);
    assert.equal(frames.at(-1).time,40);
  }
  assert.equal(result.joints.length,2);
  const fractional=compileWorkshop('a=box(1) | spin(1.5s,z)\nb=box(1) | on(a) | spin(2s,z)');
  assert.equal(fractional.motion.seconds,6);
  assert.equal(fractional.motion.cycles,4);
  assert.throws(()=>compileWorkshop(program.replace('8s','9s')),/period/);
  assert.throws(()=>compileWorkshop(program.replace('8s','0s')),/period/);
  assert.throws(()=>compileWorkshop(program.replace('5s','15s')),/period/);
});

test('only safe JSON punctuation is repaired, never expressions, missing records or truncated objects',()=>{
  const text='{"name":"un ,} y \\"a\\"","program":"one=box(1)\ntwo=sphere(.4) | on(one)",}';
  assert.deepEqual(readDirectJSON(text),{value:{name:'un ,} y "a"',program:'one=box(1)\ntwo=sphere(.4) | on(one)'},adjusted:true});
  assert.deepEqual(readDirectJSON(text,{describe:true}).adjusted,['line','comma']);
  assert.deepEqual(readDirectJSON('{"x":.2,"y":-.3,"label":"literal ,}"}',{describe:true}).adjusted,['decimal']);
  assert.deepEqual(readDirectJSON('{"label":"literal ,}"}',{describe:true}),{value:{label:'literal ,}'}});
  assert.deepEqual(readDirectJSON('{"values":[1,2,],"name":"yes",}').value,{values:[1,2],name:'yes'});
  assert.deepEqual(readDirectJSON('{"a":"[1,2,]"}'),{value:{a:'[1,2,]'}});
  for (const bad of ['{"a":[,]}','{"a":[3,,]}','eval(123)','{"a":2','{"a": ,}','{"a":null} and code','{"a":null} []'])
    assert.throws(()=>readDirectJSON(bad),SyntaxError);
});

test('direct corrections are measured and reversible, never shift an intentional gap or lose parts',()=>{
  const program=[
    'panel=box(2,1,.6)',
    'slats=box(.5,.03,.02) | front(panel,.1,.7) | row(7,y,.27)',
    'shaft=cylinder(.04,1.1,.04) | on(panel) | rotate(0,0,24)',
    'cap=sphere(.08) | on(shaft,0,.98)',
    'hover=box(.3) | left(panel) | gap(.1)',
  ].join('\n');
  const changes=[], fitted=prepareDirect('object',{program},changes);
  assert.match(fitted.program,/tip\(shaft,top\)/);
  assert.match(fitted.program,/row\(7,y,0.142857\)/);
  assert.equal(fitted.originalProgram,program);
  assert.deepEqual(fitted.design.parts.at(-1),fitted.original.parts.at(-1));
  assert.equal(fitted.design.parts.length,5);
  assert.ok(fitted.changes.includes('slats'));
  assert.ok(fitted.changes.includes('cap'));
  assert.ok(!fitted.warnings.some(q=>['cap','slats'].includes(q.part)));
  const again=prepareDirect('object',{program:fitted.program});
  assert.deepEqual(again.design,fitted.design);
  assert.ok(!regression(fitted,again));
  const broken=prepareDirect('object',{program:fitted.program+'\nextra=box(.3) | at(-1,4,0)'});
  assert.match(regression(fitted,broken),/extra/);
  const review=reviewText({plan:broken,source:reviewSource(broken),brief},'');
  assert.ok(JSON.parse(review).issues.some(i=>i.parts.includes('extra')));
  const intentional=prepareDirect('object',{program:program.replace('on(shaft,0,.98)','on(shaft,0,.98) | gap(.15)')});
  assert.equal(intentional.design.parts[3].attach.gap,.15);
  assert.ok(!intentional.design.parts[3].attach.tip);
});

test('beginner profiles, curves and actual end mounts are plain workshop geometry',()=>{
  const design=compileWorkshop('a=profile(1,1,.8,.35,.85,.7)\nb=rod(1,1,1,2,2,2,.1)\nc=sphere(.15) | tip(b)\nd=curve(.12,1,1,1,0,0,0,-1,.1,.2)');
  assert.deepEqual(design.parts[0].profile[1],[1,.5]);
  assert.equal(design.parts[3].shape,'sweep');
  assert.deepEqual(design.parts[3].path.at(-1),[-1,.1,.2,.12]);
  const r=compile(design);
  assert.ok(r.ok);
  assert.deepEqual(r.layout[2].center,[2,2,2]);
  for (const invalid of ['a=profile(1,1,1,0,0,0)','a=profile(1,1,1,1,2,1)','a=curve(1,1,1,1,2,2)',
    'a=box(1)\nb=box(1) | tip(a,left)','a=box(1)\nb=box(1) | tip(a) | gap(.2)'])
    assert.throws(()=>compileWorkshop(invalid));
});

test('small modifier-only edits retain the rest of the original statement',()=>{
  const delta=revisedInput(source,{edits:['dial | move(0,.01,0) | paint(#F17300)']});
  const revised=prepareDirect('object',delta);
  const part=revised.design.parts[1];
  assert.deepEqual(part.attach,plan.design.parts[1].attach);
  assert.deepEqual(part.at,[0,.01,0]);
  assert.equal(part.color,'#F17300');
  assert.throws(()=>revisedInput(source,{edits:['missing | paint(steel)']}));
  assert.throws(()=>revisedInput(source,{edits:['dial | move(1,1,1)\nextra=ball(1)']}));
});

test('only the exact trailing Flash envelope and compatible relative edits are recovered',()=>{
  const footer='</｜DSML｜ parameter>\n</｜DSML｜ invoke>\n</｜DSML｜ calls>';
  const patch={edits:['dial | move(0,.01,0)','dial=sphere(.18) | front(case,0,.4)']};
  const text=JSON.stringify(patch);
  const {value,adjusted}=readDirectJSON(text+footer);
  assert.equal(adjusted,'dsml');
  assert.deepEqual(readDirectJSON(text+footer,{describe:true}),{value:patch,adjusted:['dsml']});
  assert.deepEqual(readDirectJSON('{"items":[.2,.3,],}'+footer,{describe:true}).adjusted,['dsml','decimal','comma']);
  const changes=[];
  const normalized=revisedInput(source,value,changes);
  assert.deepEqual(normalized,revisedInput(source,{edits:patch.edits.slice().reverse()}));
  assert.equal(changes.length,1);
  assert.deepEqual(prepareDirect('object',normalized).design.parts[1].at,[0,.01,0]);
  for (const other of [text+footer+' more',text+footer+'{}','<｜DSML｜ invoke>'+text+footer,
    text.slice(0,-1)+footer,text+'</｜DSML｜ calls>',text+'<script></script>'+footer])
    assert.throws(()=>readDirectJSON(other),SyntaxError);
  for (const edit of ['paint(#FFFFFF)','at(1,1,1)','move(0,0,.02) | paint(#333333)'])
    assert.throws(()=>revisedInput(source,{edits:['dial=box(.2)','dial | '+edit]}));
  assert.throws(()=>revisedInput(source,{edits:['dial | move(1,0,0)','dial | move(1,0,0)']}));
});

test('symmetry correction needs the exact horizontal coordinate of the declared parent',()=>{
  const input={program:'head=box(1)\neye=spot(head,-.4,.1,.25,.23) | mirror(.4,head)'};
  const result=prepareDirect('actor',input);
  assert.equal(result.design.parts[1].mirror,'x');
  assert.equal(result.design.parts[1].mirrorAbout,'head');
  assert.equal(input.program.endsWith('mirror(.4,head)'),true);
  for (const invalid of [input.program.replace('mirror(.4','mirror(.42'),
    input.program.replace('spot(head,-.4,.1,.25,.23)','box(.22) | left(head,-.4,.1)'),
    input.program.replace('mirror(.4,head)','mirror(.4,other)')])
    assert.throws(()=>prepareDirect('actor',{program:invalid}));
  assert.throws(()=>compileWorkshop('a=box(1) | spin(.2s,y)\nb=box(.1) | on(a) | spin(.4s,x)'));
});

test('only unambiguous single-line dependencies can be moved before their users',()=>{
  const text=[
    'style(arcade)',
    'dots=spot(shell,-.3,0,.2,.1) | pair()',
    'cable=rod(base,top,shell,bottom,.04)',
    'rim=band(shell,.3,.45) | paint(#F56A3F)',
    'shell=bevel(1,1,.6) | at(0,.9,0)',
    'base=box(1,.2,.6)',
  ].join('\n');
  const changes=[];
  const repaired=prepareDirect('object',{program:text},changes);
  assert.deepEqual(repaired.design.parts.map(p=>p.name),['shell','dots','base','cable','rim']);
  assert.ok(changes.some(s=>s.includes('Soportes')));
  assert.equal(prepareDirect('object',{program:repaired.program}).program,repaired.program);
  assert.deepEqual(new Set(text.split('\n')),new Set(repaired.program.split('\n')));
  for (const bad of [
    'a=box(1) | top(b)\nb=box(1) | bottom(a)',
    'a=sphere(.2) | front(missing)\nb=box(1)',
    'a=box(.2) | top(b)\nb=box(1)\nb=box(2)',
    'a=box(.2) | top(b)\nb=box(1)\nextra=foo(a)',
  ]) assert.throws(()=>prepareDirect('object',{program:bad}));
});

test('the review uses explicit mount directions without rewriting a working saved line',()=>{
  const program='base=box(1)\narm=box(.1,.5,.1) | on(base)\ntip=sphere(.1) | tip(arm)\nfoot=box(.3) | under(base)';
  const model=prepareDirect('actor',{program});
  const source=reviewSource(model);
  const review=JSON.parse(reviewText({source,plan:model},''));
  assert.match(review.plan.program,/top\(base\)/);
  assert.match(review.plan.program,/bottom\(base\)/);
  assert.match(review.plan.program,/tip\(arm,top\)/);
  assert.equal(source.program,program);
  assert.deepEqual(prepareDirect('actor',review.plan).design,model.design);
});

test('a visual revision cannot split one suspended cluster even if another piece becomes grounded',()=>{
  const make=extras=>prepareDirect('object',{program:[
    'base=box(1)',
    'bolt=box(.2) | at(3,1,0)',...extras,
  ].join('\n')});
  const before=make(['peg=box(.2) | at(3,1.2,0)','cap=box(.2) | at(3,1.4,0)']);
  const after=make(['peg=box(.2) | top(base)','cap=box(.2) | at(3,1.4,0)']);
  assert.deepEqual(before.unattached,{meshes:3,groups:1});
  assert.deepEqual(after.unattached,{meshes:2,groups:2});
  assert.match(regression(before,after),/grupos sin apoyo/);
  const gap=prepareDirect('object',{program:'base=box(1)\ncap=box(.25) | top(base) | gap(.14)'});
  assert.equal(gap.unattached,undefined);
  assert.equal(regression(before,gap),undefined);
});

test('measure all copies of a disconnected repetition beyond the twelve-name UI sample',()=>{
  const plan=prepareDirect('object',{program:'base=box(1)\np=box(.1) | at(0,2,0) | row(17,x,.3)'});
  assert.deepEqual(plan.unattached,{meshes:17,groups:17});
  assert.equal(plan.warnings.find(w=>w.part==='p').count,17);
});

test('separate visual modifier lines can only target disjoint properties',()=>{
  const updates=[];
  const edited=revisedInput(source,{edits:['dial | scale(1.2)','dial | tip(case,top)']},updates);
  assert.equal(updates.length,1);
  const model=prepareDirect('object',edited);
  assert.equal(model.design.parts[1].attach.tip,true);
  assert.equal(model.design.parts[1].size[0],.24);
  for (const pair of [
    ['dial | top(case)','dial | front(case)'],
    ['dial | paint(#F4DEAA)','dial | paint(#222222)'],
    ['dial | move(1,2,3)','dial | move(3,4,5)'],
  ]) assert.throws(()=>revisedInput(source,{edits:pair}));
});

test('unresolved mounts offer actual earlier names without silently changing a plan',()=>{
  const base='body=box(1)\ncoat=bevel(.86,.6,.4) | front(body)\n';
  const inspect=tail=>{
    const input={name:'Trial',program:base+tail};
    let error;
    try { prepareDirect('actor',input); } catch (issue) { error=issue; }
    assert.ok(error);
    const report=supportChoices(input,error);
    assert.equal(input.program,base+tail);
    return report;
  };
  const options=inspect('leg=cylinder(.12,.3,.12) | bottom(body)/coat? | pair()');
  assert.equal(options.part,'leg');
  assert.deepEqual(options.choices.map(c=>c.to),['body','coat']);
  for (const {input,to} of options.choices) {
    const plan=prepareDirect('actor',input);
    assert.equal(plan.design.parts.at(-1).attach.to,to);
    assert.equal(plan.design.parts.at(-1).mirror,'x');
    assert.equal(plan.design.name,'Trial');
  }
  for(const name of ['bdy','boddy','bodu','boby','BODY','boyd']){
    const typo=inspect('badge=box(.2) | front('+name+',.1,.2)');
    assert.deepEqual(typo.choices.map(c=>c.to),['body']);
    assert.ok(typo.choices[0].input.program.endsWith('front(body,.1,.2)'));
  }
  assert.equal(inspect('part=box(.1) | top(ghost)'),undefined);
  assert.equal(inspect('part=box(.1) | top(link)\nlink=box(.1) | bottom(part)'),undefined);
  assert.equal(inspect('part=box(.1) | front(body,1.2,0)'),undefined);
  assert.equal(inspect('part=box(.1) | bottom(body)/unknown? | alert(1)')?.choices.some(c=>c.to==='unknown'),false);
});

test('support suggestions only change referenced arguments, including both ends and symmetry pivots',()=>{
  const base='body=bevel(1)\npost=box(.2) | top(body)\n';
  const inspect=tail=>{
    const input={program:base+tail};
    let error;
    try { prepareDirect('object',input); } catch (issue) { error=issue; }
    assert.ok(error);
    const report=supportChoices(input,error);
    assert.equal(input.program,base+tail);
    return report;
  };
  for (const [line,typo,want] of [
    ['rim=band( boddy, .1, .2 ) | paint(#F4DEAA)','boddy','body'],
    ['mask=spot(bdy,.5,.2,.3,.3) | pair()','bdy','body'],
    ['brow=stroke(bodyx,.02,-.1,.1,.1,.2)','bodyx','body'],
    ['wire=rod( body, bottom, pos, top,.01 )','pos','post'],
    ['wire=beam( postt,top,body,top,.01 )','postt','post'],
    ['eyes=box(.1) | front(body,.5,0) | mirror(x,bdy)','bdy','body'],
    ['eyes=box(.1) | front(body,.5,0) | pair(bdy)','bdy','body'],
    ['cap=box(.1) | around(bdy,5,z)','bdy','body'],
    ['logo=box(.1) | top(body,.5,0) | radial(3,y,bdy)','bdy','body'],
    ['eye=spot( bdy, .5,0,.2,.3) | pair(bdy)','bdy','body'],
    ['tag=box(.1) | front(bdy) | print(sign,BDY)','bdy','body'],
  ]) {
    const comment=' // '+typo+' | top(bdy)';
    const {choices}=inspect(line+comment);
    assert.deepEqual(choices.map(c=>c.to),[want]);
    const fixed=choices[0].input;
    assert.equal(fixed.program,base+line.replaceAll(typo,want)+comment);
    assert.deepEqual(prepareDirect('object',fixed).design.parts[0].size,[1,1,1]);
  }
  assert.equal(inspect('wire=rod(bdy,top,postt,top,.01)'),undefined);
  assert.equal(inspect('x=box(.1) | front(body,1.3,0) // front(bdy)'),undefined);
  assert.equal(inspect('x=band(x,.1,.2)'),undefined);
  assert.equal(inspect('x=band(y,.1,.2)\ny=box(.2) | top(x)'),undefined);
  assert.equal(inspect('x=box(.1) | paint(bdy)'),undefined);
});

test('one broken replacement may reuse that exact old line, only on request, and keep the other changes',()=>{
  const proposed=revisedInput(source,{edits:['aerial=rod(dial,x,y,z,roll,top,width)','dial | paint(#FCA728)']});
  let error;
  try { prepareDirect('object',proposed); } catch (issue) { error=issue; }
  assert.match(error.message,/aerial.*numéricas/);
  const option=retainPrevious(source,proposed,error);
  assert.equal(option.part,'aerial');
  assert.match(proposed.program,/roll,top,width/);
  assert.equal(option.input.program.split('\n')[2],source.program.split('\n')[2]);
  const next=prepareDirect('object',option.input);
  assert.equal(next.design.parts[1].color,'#FCA728');
  assert.equal(regression(plan,next),undefined);
  const onlyError=revisedInput(source,{edits:['aerial=rod(a,b,c,d,e,f,g)']});
  assert.equal(retainPrevious(source,onlyError,error),undefined);
  assert.equal(retainPrevious(source,{...proposed,program:proposed.program+'\naerial=box(1)'},error),undefined);
  assert.equal(retainPrevious({...source,program:'other=box(2)'},proposed,error),undefined);
  assert.equal(retainPrevious(source,proposed,Error('generic')),undefined);
});

test('implicit pairs occupy opposite halves and a stripe follows each existing instance in its local frame',()=>{
  const base='body=box(2,1,.6)\nfeet=cylinder(.32,.54,.32) | bottom(body) | pair()';
  const program=base+'\ncuff=band(feet,.15,.25) | paint(#F08844)';
  const r=prepareDirect('object',{program});
  const result=compile(r.design);
  assert.deepEqual(result.pieces.map(p=>p.name),['body','feet','feet_X','cuff','cuff__2']);
  assert.deepEqual(result.pieces.slice(1).map(p=>p.bounds.center[0]),[-.5,.5,-.5,.5]);
  assert.equal(exportGLB(r.design).stats.pieces,5);
  const placed=compileWorkshop(base.replace('bottom(body)','bottom(body,-.8,0)'));
  assert.deepEqual(placed.parts[1].attach.align,[-.8,0]);
  const moved=compileWorkshop(base+' | move(-.3,0,0)');
  assert.equal(moved.parts[1].attach.align,undefined);
  assert.deepEqual(moved.parts[1].at,[-.3,0,0]);
  assert.throws(()=>compileWorkshop(base.replace('bottom(body)','bottom(body,0,0)')),/coincide/);
  assert.throws(()=>compileWorkshop(base.replace('cylinder(.32','cylinder(1.2')),/coincide/);
  const rotated=compileWorkshop('body=bevel(.72,1.3,.51) | rotate(0,0,20) | row(3,x,1.3)\ntrim=band(body,.28,.4) | paint(#F08844)');
  const d=compile(rotated);
  assert.equal(d.pieceCount,6);
  assert.equal(exportGLB(rotated).stats.pieces,6);
  for (let i=0;i<3;i++) {
    const {transform,bounds}=d.pieces[i], trim=d.pieces[i+3];
    assert.deepEqual(trim.transform.rotation,transform.rotation);
    assert.ok(Math.abs((trim.bounds.center[0]-bounds.center[0])-.07114)<.00001);
    assert.ok(Math.abs((trim.bounds.center[1]-bounds.center[1])+.19546)<.00001);
  }
  assert.deepEqual(compile(JSON.parse(JSON.stringify(rotated))).pieces,d.pieces);
  const rod=prepareDirect('actor',{program:'post=cylinder(.1,1,.1)\ncap=sphere(.13) | top(post,top)'});
  assert.match(rod.program,/top\(post\)/);
});

test('a grounded pair supports a curved parent without losing symmetry, relation or clearance',()=>{
  const program='body=profile(.78,.62,.62,.55,.9,1,.7) | at(0,.78,0)\nleg=cylinder(.17,.34,.17) | bottom(body,-.52,.95) | pair()';
  const plan=prepareDirect('actor',{program});
  assert.equal(plan.originalProgram,program);
  assert.equal(plan.unattached,undefined);
  assert.deepEqual(plan.changes,['leg']);
  const [x,y,z]=plan.design.parts[1].at;
  assert.ok(y>.019 && y<=.025);
  assert.equal(x,0);
  assert.equal(z,0);
  assert.deepEqual(plan.design.parts[0],plan.original.parts[0]);
  assert.deepEqual(plan.design.parts[1].attach,plan.original.parts[1].attach);
  assert.deepEqual(prepareDirect('actor',{program:plan.program}).design,plan.design);
  const gap=prepareDirect('actor',{program:program+' | gap(.1)'});
  assert.equal(gap.design.parts[1].attach.gap,.1);
  assert.equal(gap.design.parts[1].at,undefined);
});

test('the recorded responses replay through current assembly and visual review without a provider',()=>{
  const {radio,owl}=JSON.parse(readFileSync(new URL('../src/data/psx/flash-assemblies.json',import.meta.url)));
  const fitted=prepareDirect(radio.profile,radio.reply);
  assert.equal(fitted.unattached,undefined);
  assert.ok(fitted.changes.includes('antip'));
  const actor=prepareDirect(owl.profile,owl.reply);
  assert.deepEqual(actor.unattached,{meshes:1,groups:1});
  assert.equal(actor.warnings[0].part,'scarftail');
  const current=prepareDirect(owl.profile,revisedInput(reviewSource(actor),owl.review.reply));
  assert.equal(current.unattached,undefined);
  assert.equal(regression(actor,current),undefined);
  assert.equal(compile(current.design).pieceCount,compile(actor.design).pieceCount);
});

test('a point in the frozen preview maps the nearest visible mesh to the authored part, including its copies',()=>{
  const plan=prepareDirect('object',{name:'Tile',program:[
    'shell=box(2,2,.4)',
    'lcd=bevel(1,1,.1) | front(shell)',
    'dot=box(.2) | front(lcd,-.6,0) | pair()',
  ].join('\n')});
  const group=buildObject(plan.design);
  try {
    const camera=new PerspectiveCamera(38,1,.1,100);
    camera.position.set(0,1,6);
    camera.lookAt(0,1,0);
    camera.updateMatrixWorld(true);
    group.updateMatrixWorld(true);
    const pick=focusPicker(camera,group);
    const points=group.children.map(c=>{
      const v=c.getWorldPosition(new Vector3()).project(camera);
      return [(v.x+1)/2,(1-v.y)/2];
    });
    // The camera and object are free to move after the JPEG is captured.
    camera.position.x=8;
    camera.lookAt(0,2,0);
    camera.updateMatrixWorld(true);
    group.position.y=99;
    group.updateMatrixWorld(true);
    assert.deepEqual(points.map(p=>pick(...p)),['lcd','lcd','dot','dot']);
    assert.equal(pick(.01,.01),undefined);
    assert.equal(focusPicker(camera,undefined),undefined);
    const point={fromLeftPct:50,fromTopPct:38.2,part:'dot',unrelated:'drop'};
    const text=point=>JSON.parse(reviewText({plan,source:reviewSource(plan)},'red',point));
    assert.deepEqual(text(point).point,{fromLeftPct:50,fromTopPct:38.2,part:'dot'});
    assert.deepEqual(text({...point,part:'nonexistent'}).point,{fromLeftPct:50,fromTopPct:38.2});
    assert.equal(text().point,undefined);
    assert.throws(()=>text({...point,fromTopPct:-1}));
  } finally { disposeObject(group); }
});
