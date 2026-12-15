import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { editProgram, makeObject, objectIntent } from '../server/agent/object-profile.js';
import { compileWorkshop } from '../src/modules/objects/workshop.js';
import { compile, repair } from '../object-api.js';

test('workshop: compact tuples produce the same bounded JSON as the offline API', () => {
  const source = [
    'jar=lathe(2,2,2,.2,0,1,.55,.3,1)',
    'stripe=band(jar,.2,.4,.01) | paint(trim)',
    'tube=sweep(0,0,0,.2,0,2,0,.3,1,3,0,.1)',
    'leaf=loft(1,2,.2,0,.1,.2,.5,1,1,1,.1,.1) | on(jar)',
    'fin=loft5(2,1,.5,0,.3,.2,0,0,1,1,1,.1,0) | right(jar)',
    'frame=extrude(2,2,.2,-1,-1,1,-1,1,1,-1,1) | hole(-.2,-.2,.2,-.2,.2,.2,-.2,.2) | front(jar)',
    'axis=rod(0,1,0,0,2,0,.14)',
    'brace=beam(0,0,0,1,1,0,.1)',
    'w=wheel() | right(jar) | self(back) | gap(.02) | mirror(x,jar)',
    'cap=box(.2,.2,.2) | front(w) | copy(1) | pin(hub)',
  ].join('\n');
  const recipe = compileWorkshop(source);
  const out = compile(recipe);
  assert.ok(out.ok,JSON.stringify(out.issues));
  assert.equal(recipe.parts[1].on,'jar');
  assert.equal(recipe.parts[5].holes.length,1);
  assert.equal(recipe.parts.at(-1).attach.pin,'hub');
  assert.ok(out.pieces.some((piece)=>piece.name==='w_X__tire'));
  assert.throws(()=>compileWorkshop('bad=loft(1,2,3,0,1)'));
});

test('one line repair, conservative autofix, isolated drafts and no editor calls while iterating', async () => {
  const sent = [], plans = [];
  const route=async (name,args)=>{sent.push({name,args});return {ok:true,data:{previewId:'preview_12345678'}};};
  route.onObjectPlan = (plan)=>plans.push(plan);
  const first = await makeObject(route,{name:'Tractor',repair:false,program:'base=box(2,1,2)\ntires=wheel() | right(base) | at(.03,0,0)'});
  assert.equal(sent.length,0);
  assert.equal(first.data.warnings[0].code,'MOUNT_GAP');
  await assert.rejects(makeObject(async()=>{},{draft:first.data.draft,accept:true}),/unknown/);
  const second = await makeObject(route,{draft:first.data.draft,repair:true});
  assert.equal(second.data.inserted,true);
  assert.deepEqual(sent.map((s)=>s.name),['preview_object','commit_object']);
  assert.deepEqual(plans[0].changes,['tires']);
  assert.deepEqual(plans[0].design.parts[1].at,[0,0,0]);
  assert.match(plans[0].program,/\.03/);
});

test('target by root name, recover an out-of-range line and keep the module untouched', async () => {
  const named = {program:'module one\npiece=box(2,2,2)\nend\npiece=one()\nbulb=sphere(1,1,1)'};
  const fixed = editProgram(named,{replace:[
    {part:'piece',text:'piece=one() | paint(trim)'},
    {line:6,text:'bulb=sphere(1,1,1) | paint(#ffde80,light)'},
  ]});
  assert.equal(fixed.program.split('\n')[1],'piece=box(2,2,2)');
  assert.equal(compileWorkshop(fixed.program).parts[1].color,'#ffde80');
  assert.throws(()=>editProgram(named,{replace:[{part:'missing',text:''}]}));
  assert.throws(()=>editProgram(named,{replace:[{part:'piece',text:''},{line:4,text:''}]}));
  assert.throws(()=>compileWorkshop('ball=sphere(1,1,1) | paint(#ff2233,typo)'));
  assert.throws(()=>editProgram(null,{program:'build(windmill)'}));
  await assert.rejects(makeObject(async()=>{},{program:'b=box(1,2,3)',contact:0.51}));
});

test('recorded text-only Flash programs can be rebuilt with a bounded contact fix, without selecting models', async () => {
  const plans = JSON.parse(await readFile(new URL('../src/data/psx/object-plans.json',import.meta.url)));
  const expected = {'flash-pez':26,'flash-gramofono':35,'flash-trolebus':33,'flash-quiosco':44,'flash-luna':58};
  assert.deepEqual(Object.keys(plans).sort(),Object.keys(expected).sort());
  for (const [id,plan] of Object.entries(plans)) {
    const {program,original,design,options,changes} = plan;
    assert.ok(compile(original).ok,id);
    const calls = [];
    let saved;
    const route = async (command)=>{calls.push(command);return {ok:true,data:{previewId:'preview_12345678'}};};
    route.onObjectPlan = (item)=>{saved=item;};
    const first = await makeObject(route,{name:design.name,program});
    if (id==='flash-pez') {
      assert.equal(first.data.inserted,false);
      assert.ok(first.data.warnings.some((i)=>i.fix?.contact>0.1));
      const review = await makeObject(route,{draft:first.data.draft,review:true,contact:options.meshTolerance});
      assert.deepEqual(review.data.warnings,[]);
      assert.equal(calls.length,0);
      assert.equal((await makeObject(route,{draft:review.data.draft})).data.inserted,true);
      const edits = repair(saved.original,options).changes;
      assert.deepEqual(edits.filter((e)=>e.piece.startsWith('fin')).map((e)=>e.related),['body','body']);
      assert.deepEqual(edits.filter((e)=>e.piece.startsWith('pup')).map((e)=>e.related),['eyeL','eyeR']);
    } else assert.equal(first.data.inserted,true);
    assert.deepEqual(calls,['preview_object','commit_object']);
    assert.deepEqual(saved.design,design,id);
    assert.deepEqual(saved.changes,changes,id);
    const result = compile(saved.design);
    assert.ok(result.issues.every((i)=>i.code==='TRIANGLES_OVER_BUDGET'));
    assert.equal(result.pieceCount,expected[id]);
    if (id==='flash-luna') {
      assert.equal(plan.appliedOnInsert,true);
      assert.equal(plan.usage.tools,2);
      assert.equal(result.triangles,1976);
      assert.deepEqual(result.joints.map((j)=>j.target),['sunRaysA','sunRaysB','sunHalo']);
      assert.ok(result.joints.every(j=>j.seconds===16));
    }
  }
});

test('check explicit motion and lettering, then fix both with two lines on the same draft', async () => {
  const sent=[];
  const route=async (name,args)=>{sent.push({name,args});return {ok:true,data:{previewId:'preview_12345678'}};};
  route.objectIntent=objectIntent('Una tienda con rótulo y una visera que se abra.');
  const source='body=box(3,3,2)\nsign=box(2,.5,.1) | front(body,0,.7) | paint(trim)\nshade=box(3,.1,1) | front(body,0,.4)';
  const initial=await makeObject(route,{name:'Kiosco',program:source});
  assert.deepEqual(initial.data.warnings.map(i=>i.code),['MOTION_MISSING','LETTERING_MISSING']);
  assert.equal(sent.length,0);
  const result=await makeObject(route,{draft:initial.data.draft,
    program:'shade | hinge(3s,x,edge_back,-60)\nsign | print(sign,ПРЕССА)'});
  assert.ok(result.data.inserted);
  const out=compile(sent[0].args.recipe);
  assert.equal(out.joints[0].pivotFace,'back');
  assert.equal(out.pieces.find(p=>p.id==='sign').material,'print-1');
  assert.deepEqual(objectIntent('Una figura estática sin animación y un rótulo en blanco.'),{motion:false,lettering:false});
});

test('one grid statement can place, print and address a wall of distinct covers with independent pivots', () => {
  const design=compileWorkshop([
    'rack=box(2.15,1.52,.25) | paint(#372523)',
    'books=box(.3,.4,.06) | front(rack) | grid(6,3,xy,.34,.45) | colors(#ad3049,#2786af,trim,#2f604d,accent) | print(cover) | spin(4s,y,each)',
    'badge=bevel(.04,.04,.03,.08) | front(books) | copy(18)',
  ].join('\n'));
  const r=compile(design);
  assert.ok(r.ok);
  assert.deepEqual(r.issues,[]);
  assert.equal(r.layout[1].centers.length,18);
  assert.equal(r.joints.length,18);
  assert.equal(r.pieces[18].id,'books_18');
  assert.equal(r.pieces[1].color,r.pieces[6].color);
  assert.notEqual(r.pieces[1].material,r.pieces[6].material);
  assert.equal(design.parts[2].chamfer,.08);
  assert.equal(r.layout[2].center[0],.85);
  assert.equal(r.layout[2].center[1],.45);
  assert.ok(r.joints.every((j,i)=>j.pieces.length===1 && j.pieces[0]===r.pieces[i+1].id));
  for (const bad of ['grid(1,2,xy,.5,.5)','grid(3,3,xx,.5,.5)','grid(32,32,zy,.5,.3)','colors(#fff,#123)'])
    assert.throws(()=>compileWorkshop('a=box(.2,.3,.2) | '+bad));
  const grid=design.parts[1];
  const check=(step)=>compile({name:'invalid',parts:[design.parts[0],{...grid,repeat:step}]});
  assert.equal(check({count:4,step:[1,0,0],rows:3,rowStep:[-1,0,0]}).ok,false);
  assert.equal(check({count:32,step:[1,0,0],rows:32,rowStep:[0,1,0]}).issues[0].code,'GEOMETRY_LIMIT');
});
