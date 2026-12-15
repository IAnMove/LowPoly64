import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { editProgram, makeObject, objectIntent, objectTool } from '../server/agent/object-profile.js';
import { compileWorkshop } from '../src/modules/objects/workshop.js';
import { compile, inspect, repair, styles } from '../object-api.js';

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

test('small inputs and around() use the same editable mounts on offset axes, including subsequent edits',()=>{
  const header='hub=ring(1.2,.24) | at(-1.5,2.4,.9)';
  const initial='flaps=box(.08,.31,.16) | at(3,-2,1) | radial(8,z,hub)';
  const fixed=compileWorkshop(header+'\n'+initial+'\nflaps | around(hub,8,z)');
  const expected=compileWorkshop('hub=ring(1.2,1.2,.24) | at(-1.5,2.4,.9)\nflaps=box(.08,.31,.16) | on(hub) | surface() | radial(8,z,hub)');
  assert.deepEqual(fixed,expected);
  assert.ok(compile(fixed).issues.every(i=>i.severity!=='warning'));
  const shapes=compileWorkshop([
    'ball=sphere(.4) | rotate(90,x)',
    'skirt=cylinder(.32,.08) | rotate(z,45) | on(ball)',
    'boxy=box(.34) | on(skirt)',
  ].join('\n'));
  assert.deepEqual(shapes.parts[0].size,[.4,.4,.4]);
  assert.deepEqual(shapes.parts[0].rotation,[90,0,0]);
  assert.deepEqual(shapes.parts[1].size,[.32,.08,.32]);
  assert.deepEqual(shapes.parts[1].rotation,[0,0,45]);
  assert.deepEqual(shapes.parts[2].size,[.34,.34,.34]);
  const gap = compileWorkshop('hub=cylinder(1,.2) | at(2,1,.5)\nfin=box(.12,.2,.4) | front(hub) | gap(.02) | around(hub,6,y)');
  assert.deepEqual(gap.parts[1].attach,{to:'hub',face:'front',surface:true,gap:.02});
  for(const tail of ['around(hub,1)','around(missing,3,x)','around(hub,8,w)','around(hub,300,y)','rotate(90,name)'])
    assert.throws(()=>compileWorkshop(header+'\nf=box(.2) | '+tail));
  assert.throws(()=>compileWorkshop('f=row(12,z,0)'),/repeats a shape/);
  assert.ok(compileWorkshop('module row\na=box(.4)\nend\nb=row()'));
});

test('one verified draft instruction fixes a whole disconnected radial array and synchronizes its spin',async()=>{
  const sent=[];
  const route=async (name,args)=>{sent.push({name,args});return {ok:true,data:{previewId:'preview_12345678'}};};
  const source=[
    'base=box(2.6,3.4,1.4) | at(0,1.9,0)',
    'axis=ring(1.15,.22) | at(0,2.55,.76) | spin(10s,z)',
    'blades=box(.1,.34,.1) | move(.68,0,0) | radial(4,z,axis) | paint(trim)',
  ].join('\n');
  const draft=(await makeObject(route,{name:'Fan',program:source,review:true})).data;
  assert.equal(draft.centers,undefined);
  assert.equal(draft.warnings.length,1);
  assert.equal(draft.warnings[0].line,3);
  assert.equal(draft.warnings[0].piece,'blades');
  assert.equal(draft.warnings[0].fix.program,'blades | around(axis,4,z) | spin(10s,z)');
  assert.equal(draft.warnings[0].remaining,0);
  assert.ok(JSON.stringify(draft).length<450);
  assert.equal(sent.length,0);
  const review=(await makeObject(route,{draft:draft.draft,...draft.warnings[0].fix,review:true,centers:true})).data;
  assert.equal(review.centers.length,3);
  assert.deepEqual(review.warnings,[]);
  assert.equal(sent.length,0);
  const second=await makeObject(route,{draft:review.draft});
  assert.equal(second.data.inserted,true);
  const result=compile(sent[0].args.recipe);
  assert.equal(result.pieceCount,6);
  assert.equal(result.joints.length,2);
  assert.equal(result.joints[1].pieces.length,4);
  assert.deepEqual(result.joints[0].pivot.map(n=>+n.toFixed(5)),result.joints[1].pivot.map(n=>+n.toFixed(5)));
  const deliberate=(await makeObject(route,{review:true,program:source.replace('move(.68,0,0)','on(axis) | gap(.3)')})).data;
  assert.ok(deliberate.warnings.every(w=>!w.fix?.program));
});

test('radial contact samples each facet of an offset hub, preserves gaps and shares a fixed axle with odd counts',()=>{
  for (const n of [3,5,7,8,11,12,16,24,31]) {
    const input=gap=>({program:[
      'rim=ring(1.2,.24) | at(-1.5,2.4,.9) | spin(5s,z)',
      'tabs=box(.055,.31,.16) | paint(trim) | around(rim,'+n+',z) | gap('+gap+') | spin(5s,z)',
    ].join('\n')});
    for (const gap of [0,.03]) {
      const out=compile(input(gap));
      assert.ok(out.ok,JSON.stringify(out.issues));
      const [x,y,z]=out.layout[0].worldCenter;
      assert.deepEqual(out.joints[1].pivot,out.joints[0].pivot);
      if (!gap) assert.deepEqual(out.issues,[],String(n));
      // Cross-section through the ring is a regular dodecagon with an
      // external radius of 0.6. Compute the ray/edge distance independently.
      const sector=Math.PI/6;
      for(const [i,p] of out.layout[1].centers.entries()) {
        const angle=i*2*Math.PI/n;
        const radius=.6*Math.cos(sector/2)/Math.cos(angle%sector-sector/2);
        const length=radius+.155+gap;
        assert.ok(Math.abs((p[0]-x)+length*Math.sin(angle))<1e-5,n+' x '+i);
        assert.ok(Math.abs((p[1]-y)-length*Math.cos(angle))<1e-5,n+' y '+i);
        assert.ok(Math.abs(p[2]-z)<1e-5);
      }
    }
  }
  for(const drive of ['lift(4s,y)','spin(4s,x)','hinge(4s,y,edge_left,-30)','spin(4s,z,each)']) {
    const invalid=compile({program:'hub=ring(1,.1) | '+drive+'\npeg=box(.05,.2,.1) | around(hub,5,z) | spin(4s,z)'});
    assert.equal(invalid.ok,false,drive);
  }
});

test('copy names, material swatches and short signs normalize to plain JSON without side effects',()=>{
  const listing=styles({paints:true});
  assert.equal(Object.keys(listing.paints).length,20);
  assert.ok(!styles().paints);
  assert.equal(styles({paints:'yes'}).ok,false);
  const design=compileWorkshop([
    'rib=box(.08,1.2,.1) | at(-1.78,1.02,.55) | paint(brass)',
    'twin=rib | at(1.78,1.02,.55) | paint(steel) | scale(1.5)',
    'panel=box(2,.5,.1) | print(NIGHT_7) | paint(black)',
    'plate=panel | on(panel) | print(sign,EXPRESS)',
    'dots=sphere(.12) | row(3,x,.25) | colors(ivory,copper,leather)',
  ].join('\n'));
  const [a,b,p,q,dots]=design.parts;
  assert.equal(a.color,listing.paints.brass);
  assert.deepEqual(a.size,[.08,1.2,.1]);
  assert.equal(b.color,listing.paints.steel);
  assert.deepEqual(b.at,[1.78,1.02,.55]);
  assert.deepEqual(p.print,{pattern:'sign',text:'NIGHT 7'});
  assert.equal(q.print.text,'EXPRESS');
  assert.deepEqual(dots.colors,['ivory','copper','leather'].map(k=>listing.paints[k]));
  assert.ok(compile(JSON.parse(JSON.stringify(design))).ok);
  listing.paints.brass='#000000';
  assert.equal(styles({paints:true}).paints.brass,a.color);
  assert.throws(()=>compileWorkshop('a=constructor'));
  assert.throws(()=>compileWorkshop('a=box(1) | paint(constructor)'));
  assert.throws(()=>compileWorkshop('x=a\na=box(.3)'));
  assert.throws(()=>compileWorkshop('x=box(.4) | print(unknown)'));
});

test('a patch and an identical echoed declaration create one part, preserving relative edits and distinct scopes',()=>{
  const prev={program:'a=box(1)\nb=box(.2) | on(a)'};
  const text='b=box(.3) | on(a)';
  const updated=editProgram(prev,{replace:[{part:'b',text}],program:text+'\nb | move(.01,0,0)\nb | move(.01,0,0)'});
  const recipe=compileWorkshop(updated.program);
  assert.equal(recipe.parts.length,2);
  assert.deepEqual(recipe.parts[1].at,[.02,0,0]);
  const different=editProgram(prev,{replace:[{part:'b',text}],program:'b=box(.6) | on(a)'});
  assert.throws(()=>compileWorkshop(different.program),/Duplicate part/);
  const module=editProgram(prev,{replace:[{part:'b',text}],program:'module mySet\na=box(.4)\n'+text+'\nend'});
  assert.equal(compileWorkshop(module.program).modules[0].parts.length,2);
});

test('lettering diagnostics measure printed strokes, give the blocking piece and work on rotated faces',async()=>{
  for (const [face,rotation,block] of [['front','0,0,0','front'],['front','0,90,0','right'],['top','0,0,0','on'],['back','0,0,0','back']]) {
    const sign='sign=box(2,.55,.3) | rotate('+rotation+') | print(sign,EXPRESS,'+face+')';
    const program=sign+'\ncover=box(3,3,3) | '+block+'(sign)';
    const report=inspect({program},{lettering:true,parts:['cover'],compact:true});
    const issue=report.issues.find(i=>i.code==='LETTERING_BLOCKED');
    assert.ok(issue,face+JSON.stringify(report.issues));
    assert.equal(issue.measure.face,face);
    assert.equal(issue.measure.value,100);
    assert.equal(issue.piece,'sign');
    assert.equal(issue.related,'cover');
    assert.equal(issue.path,'/parts/0');
    assert.ok(!inspect({program}).issues.some(i=>i.code==='LETTERING_BLOCKED'));
    assert.ok(!inspect({program:sign},{lettering:true}).issues.some(i=>i.code==='LETTERING_BLOCKED'));
  }
  const route=async ()=>({ok:true,data:{previewId:'preview_12345678'}});
  route.objectIntent=objectIntent('Una caja con el letrero EXPRESS');
  const program='sign=box(2,.55,.1) | print(EXPRESS)\nbar=box(.85,.55,.1) | front(sign) | paint(trim)';
  const held=await makeObject(route,{program});
  assert.equal(held.data.inserted,false);
  assert.equal(held.data.warnings[0].code,'LETTERING_BLOCKED');
  assert.equal(held.data.warnings[0].related,'bar');
  assert.equal(held.data.warnings[0].line,1);
  const fixed=await makeObject(route,{draft:held.data.draft,replace:[{part:'bar',text:'bar=box(.85,.15,.1) | under(sign) | paint(trim)'}]});
  assert.equal(fixed.data.inserted,true);
  assert.equal(inspect({program},{lettering:'yes'}).issues[0].code,'INVALID_OPTION');
});

test('the only component example given to Flash stays printable, mounted, animated and in budget',()=>{
  const example=objectTool.description.split('Example of syntax only:\n')[1].split('\nShapes(w,h,d)')[0];
  const report=compile({program:example});
  assert.equal(report.pieceCount,15);
  assert.equal(report.triangles,516);
  assert.equal(report.joints.length,1);
  assert.deepEqual(inspect({program:example},{lettering:true}).issues,[]);
  assert.ok(objectTool.description.length<3500);
});

test('propose one opt-in edit for out-of-range mounts and hidden lettering, with no silent placement changes',async()=>{
  const send=[],plans=[];
  const route=async (name,args)=>{send.push({name,args});return {ok:true,data:{previewId:'preview_12345678'}};};
  route.objectIntent=objectIntent('Un mueble con el letrero CAFE');
  route.onObjectPlan=p=>plans.push(p);
  const program=[
    'style(deco)',
    'wall=bevel(3,3,1) | paint(works,body)',
    'sign=box(1.6,.5,.1) | at(0,.8,0) | print(CAFE)',
    'ledge=box(2,.2,.6) | front(wall,0,-1.3) | paint(brass)',
    'brace=box(2,.3,.2) | back(wall,0,-1.5) | paint(works,shadow)',
  ].join('\n');
  const raw=compile({program});
  assert.equal(raw.ok,false);
  assert.deepEqual(raw.issues.map(i=>i.path),['/program/4','/program/5']);
  assert.deepEqual(raw.issues.map(i=>i.piece),['ledge','brace']);
  const initial=(await makeObject(route,{name:'Cupboard',program})).data;
  assert.equal(initial.line,4);
  assert.equal(initial.also[0].line,5);
  assert.match(initial.fix.program,/ledge \| front\(wall,0,-1\)/);
  assert.match(initial.fix.program,/brace \| back\(wall,0,-1\)/);
  assert.match(initial.fix.program,/sign \| front\(wall/);
  assert.equal(send.length,0);
  await assert.rejects(makeObject(route,{apply:true,program}),/proposed fix/);
  await assert.rejects(makeObject(route,{draft:initial.draft,apply:true,program:'sign | move(.1,0,0)'}));
  const reviewed=(await makeObject(route,{draft:initial.draft,apply:true,review:true})).data;
  assert.deepEqual(reviewed.warnings,[]);
  assert.equal(send.length,0);
  await assert.rejects(makeObject(route,{draft:reviewed.draft,apply:true}));
  const inserted=(await makeObject(route,{draft:reviewed.draft})).data;
  assert.ok(inserted.inserted);
  assert.equal(plans[0].assisted,1);
  assert.ok(plans[0].program.startsWith(program+'\n'));
  const settled=send[0].args.recipe;
  assert.equal(settled.parts[0].color,styles({style:'works'}).styles.works.palette.body);
  assert.equal(settled.parts[3].color,styles({style:'works'}).styles.works.palette.shadow);
  assert.deepEqual(inspect(settled,{lettering:true}).issues,[]);
  assert.equal(compile({program}).ok,false);
});

test('full echoed declarations update in place only when unambiguous and consistent with every replacement',()=>{
  const original={name:'Bench',program:'style(arcade)\nbody=box(1)\nleg=box(.2) | under(body)'};
  const corrected='leg=box(.3) | under(body)';
  const updated=editProgram(original,{replace:[{part:'leg',text:corrected}],program:'body=box(2)\n'+corrected});
  assert.equal(updated.program,'style(arcade)\nbody=box(2)\n'+corrected);
  assert.equal(compileWorkshop(updated.program).parts.length,2);
  const conflict=editProgram(original,{replace:[{part:'leg',text:corrected}],program:'body=box(2)\nleg=box(.1)'});
  assert.throws(()=>compileWorkshop(conflict.program),/Duplicate part/);
  assert.throws(()=>compileWorkshop('x=box(.4) | paint(deco,madeUp)'));
});

test('group repeated bad commands and repair only the broken operation on each original line', async () => {
  const submitted = [], source = [];
  const route=async (name,args)=>{submitted.push({name,args});return {ok:true,data:{previewId:'preview_12345678'}};};
  route.onObjectPlan=p=>source.push(p.program);
  const program=[
    'style(works)',
    'wall=box(3,2,.4) | paint(darkAzure,body)',
    'screen=box(1.6,.6,.1) | front(wall,0,.7,.1) | paint(black) // front(wall)',
    'print(screen,NORTE)',
    'lamp=box(.2,.2,.1) | front(wall,-.62,-.52,.1) | paint(ivory) | mirror(x)',
    'button=box(.2,.2,.1) | front(wall,0,-.52,.1) | paint(red)',
  ].join('\n');
  const raw=compile({program});
  assert.equal(raw.ok,false);
  assert.deepEqual(raw.issues.map(i=>[i.piece,i.path]),[
    ['wall','/program/2'],['screen','/program/3'],['lamp','/program/5'],['button','/program/6'],
  ]);
  const draft=(await makeObject(route,{program})).data;
  assert.equal(draft.piece,'wall');
  assert.equal(draft.also.length,1);
  assert.deepEqual(draft.also[0].sameLines,[5,6]);
  assert.match(draft.also[0].error,/parent,u,v/);
  assert.equal(submitted.length,0);
  const replace=[
    {part:'wall',text:'| paint(#024,body)'},
    {part:'screen',text:'| front(wall,0,.7)'},
    {part:'lamp',text:'| front(wall,-.62,-.52)'},
    {part:'button',text:'| front(wall,0,-.52)'},
  ];
  const reviewed=(await makeObject(route,{draft:draft.draft,replace,review:true})).data;
  assert.equal(reviewed.pieces,5);
  assert.equal(submitted.length,0);
  const result=(await makeObject(route,{draft:reviewed.draft})).data;
  assert.ok(result.inserted, JSON.stringify(result));
  assert.equal(source[0].split('\n')[2],'screen=box(1.6,.6,.1) | front(wall,0,.7) | paint(black) // front(wall)');
  const shape=submitted[0].args.recipe;
  assert.equal(shape.parts[1].print.text,'NORTE');
  assert.equal(shape.parts[2].mirror,'x');
  assert.deepEqual(shape.parts[2].attach.align,[-.62,-.52]);
  assert.deepEqual(compileWorkshop('a=box(1)\nprint(a,sign,Via_1)'),compileWorkshop('a=box(1) | print(sign,Via_1)'));
});

test('reject ambiguous command replacements and bound malformed-line diagnostics without publishing partial shapes', () => {
  const previous={program:'a=box(1) | move(1,0,0) | move(0,1,0) | paint(white)'};
  for (const text of ['| move(0,1,1)','| scale(2)','| paint(blue) | move(1,0,0)','| paint(blue)\nb=box(1)','| paint(blue) // x'])
    assert.throws(()=>editProgram(previous,{replace:[{line:1,text}]}));
  assert.equal(editProgram(previous,{replace:[{line:1,text:'| paint(blue)'}]}).program,
    'a=box(1) | move(1,0,0) | move(0,1,0) | paint(blue)');
  for (const program of ['print(missing,A)','a=box(1)\nprint(a,alert(1))','a=box(1)\nmodule m\nprint(a,NO)\nend'])
    assert.equal(compile({program}).ok,false);
  const many=compile({program:Array.from({length:60},(_,i)=>'p'+i+'=box(1) | front(0,.1,.2)').join('\n')});
  assert.equal(many.ok,false);
  assert.equal(many.issues.length,16);
  assert.equal(many.design,undefined);
});

test('field diagnostics survive later text and material edits on the same piece', () => {
  const prefix='wall=box(2)\nplate=box(1,.5,.1)';
  const suffix='\nprint(plate,ENTRY)\nplate | paint(brass)';
  for(const [middle,line] of [[' | front(wall,3,0)',2],['\nplate | front(wall,3,0)',3]]) {
    const res=compile({program:prefix+middle+suffix});
    assert.equal(res.issues[0].piece,'plate');
    assert.equal(res.issues[0].path,'/program/'+line);
  }
});
