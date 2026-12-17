import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { readFileSync } from 'node:fs';
import { compile, exportGLB, renderViews, inspect } from '../object-api.js';
import { compileWorkshop } from '../src/modules/objects/workshop.js';
import { compileObject } from '../src/modules/objects/object-design.js';
import { prepareDirect, directInstructions } from '../src/modules/agent/deepseek-plan.js';
import { readDirectJSON } from '../src/modules/agent/direct-json.js';
import { recoverAssembly } from '../src/modules/agent/direct-rescue.js';
import { supportChoices } from '../src/modules/agent/direct-support.js';
import { editableWorkshop, initialFinish, paintTrials, withFinish, workshopProgram } from '../src/modules/agent/direct-appearance.js';
import { reviewSource } from '../src/modules/agent/direct-review.js';

const make=(...lines)=>({...compileWorkshop(lines.join('\n')),name:'Studio'});
const actor=(program,edits=[])=>prepareDirect('actor',{name:'Actor',program},edits);
const object=(program,edits=[])=>prepareDirect('object',{name:'Prop',program},edits);
const face='head=form(.94,1,.92,.44,.72,.07,.34) | paint(#F2BA92)';
const ink=' | eyes(#265549,.38,.1,.42,.3,.1) | mouth(#723643,-.45,.42,.1,.09)'+
  ' | ink(#653957,.06,-.13,-.1,0,-.17,.03,-.08) | oval(#DE8768,-.52,-.18,.27,.12)';
const hair='hair=drape(head,.83,-.63,.37,.11) | paint(#44324D)';
const mapFor=(compiled,name)=>{
  const piece=compiled.pieces.find(p=>p.part===name);
  return compiled.materials.find(t=>t.id===piece.material)?.texture;
};
const geometry=c=>c.pieces.map(({id,part,transform,mesh,bounds,triangles})=>({
  id,part,transform,bounds,triangles,points:mesh.triangles.flat().map(n=>mesh.vertices[n]),
}));

test('indexed finishes keep transforms and the actual triangle stream, even through UV seams',()=>{
  const rig=make('case=bevel(1.4,.74,.54) | paint(#693232)',
    'collar=band(case,.65,.76) | material(metal)','visor=tile(case,front,0,0,.91,.39) | material(glass)',
    'boot=box(.29,.18,.46) | bottom(case,-.6,0) | pair() | material(leather)',
    'ball=sphere(.27) | top(case)','pin=rod(ball,case,.13,.06) | material(wood)',
    'tag=box(.3,.15,.07) | front(visor) | print(sign,ID)');
  const original=structuredClone(rig),raw=compile(rig);
  assert.ok(raw.ok);
  const pictures=new Set();
  for(const finish of ['plain','psx','story','worn']) {
    const input={...rig,finish},out=compile(input);
    assert.ok(out.ok);
    assert.deepEqual(out.bounds,raw.bounds);
    assert.deepEqual(geometry(out),geometry(raw));
    assert.deepEqual(out,compile(JSON.parse(JSON.stringify(input))));
    assert.deepEqual(mapFor(out,'tag'),mapFor(raw,'tag'));
    if(finish==='plain') assert.ok(!mapFor(out,'case'));
    else {
      const maps=out.materials.map(m=>m.texture);
      assert.ok(maps.every(Boolean));
      for(const t of maps) {
        assert.equal(t.format,'indexed4');
        assert.equal(t.palette.length,16);
        assert.equal(t.rows.length,t.height);
        assert.ok(t.rows.every(s=>s.length===t.width && /^[0-9a-f]+$/.test(s)));
        assert.ok(t.palette.every(s=>/^#[0-9a-f]{6}$/i.test(s)));
      }
      pictures.add(JSON.stringify(mapFor(out,'case')));
      assert.ok(out.pieces.every(p=>p.mesh.uv.length===p.mesh.vertices.length &&
        p.mesh.triangles.flat().every(i=>p.mesh.uv[i].every(n=>Number.isFinite(n) && n>=0 && n<=1))));
    }
  }
  assert.equal(pictures.size,3);
  assert.deepEqual(original,rig);
});

test('small accessories are painted in their local space and respect authored opt-outs',()=>{
  const rig=make('finish(psx)',
    'bag=bevel(.64,.5,.27) | material(leather)',
    'bagStrap=box(.68,.08,.28) | top(bag) | material(leather)',
    'globe=sphere(.44) | top(bagStrap) | material(glass)',
    'envelope=box(.48,.22,.04) | back(bag) | material(paper)',
    'hand=sphere(.26) | right(bag) | material(skin)',
    'button=disc(bag,left,.2,.1,.18,.04) | material(rubber)');
  const raw=compile({...rig,finish:'plain'}),painted=compile(rig);
  assert.ok(painted.ok);
  assert.deepEqual(geometry(raw),geometry(painted));
  const indices=id=>new Set(mapFor(painted,id).rows.join(''));
  assert.ok(indices('bag').has('e')); // brass catch
  assert.ok(!indices('bagStrap').has('e'));
  assert.ok(indices('globe').has('d')); // curved specular
  for(const name of ['envelope','button','hand']){
    assert.ok(indices(name).size>4);
    const bare=structuredClone(rig);
    bare.parts.find(p=>p.name===name).material='plain';
    assert.equal(mapFor(compile(bare),name),undefined);
  }
  assert.deepEqual(exportGLB(rig).glb,exportGLB(JSON.parse(JSON.stringify(rig))).glb);
});

test('eyes, mouth, pen and ovals are painted on the head even in flat mode without geometry',()=>{
  const plain=compile(make(face,hair));
  const design=make('finish(plain)',face+ink,hair);
  const result=compile(design);
  assert.ok(result.ok);
  assert.deepEqual(geometry(result),geometry(plain));
  assert.equal(result.pieceCount,2);
  const tex=mapFor(result,'head');
  assert.equal(tex.filter,'nearest');
  for(const color of ['#265549','#723643','#653957','#de8768']){
    const i=tex.palette.indexOf(color);
    assert.ok(i>=0 && tex.rows.join('').includes(i.toString(16)),color);
  }
  assert.equal(mapFor(result,'hair'),undefined);
  assert.deepEqual(exportGLB(design).glb,exportGLB(JSON.parse(JSON.stringify(design))).glb);
  assert.ok(exportGLB(design).stats.textures>0);
  assert.equal(design.parts[1].boxiness,design.parts[0].boxiness);
  assert.equal(compile(make('form0=form(1,1,1,.4,.6,.1)')).triangles,
    compile(make('form1=form(1,1,1,.4,.6,.1,1)')).triangles);
});

test('malformed curves, oversized ink and invalid surface hints cannot bypass validation',()=>{
  for(const suffix of ['eyes(#123456,.1,0,.7,.25)','mouth(#123456,-.35,1,.1,-.1)',
    'ink(#123456,.06,-1.2,0,1,.2)','oval(#123456,0,0,3,.1)','material(http://example.com/a)',
    'material(foo)','print(sign,HI) | oval(#123456,0,0,.2,.1)']) {
    assert.throws(()=>compileWorkshop(face+' | '+suffix),/./);
  }
  for(const second of ['drape(head,.2,-.8)','drape(head,1,-1.4)','drape(head,.5,.5,2)',
    'form(1,2,1,.3,.4,0,1.1)','disc(head,diagonal,0,0,.7,.1)','tile(head,left,0,0,-1,.4)'])
    assert.throws(()=>make(face,'bad='+second));
  const recipe=make(face+ink);
  for(const bad of [{...recipe,finish:'file:///not-allowed'},
    {...recipe,parts:[{...recipe.parts[0],marks:[{op:'oval',color:'url(a)',points:[0,0,1,1]}]}]},
    {...recipe,parts:[{...recipe.parts[0],marks:Array(13).fill(recipe.parts[0].marks[2])}]},
    {...recipe,parts:[{...recipe.parts[0],marks:Array.from({length:7},(_,i)=>({op:'oval',color:'#abcdef'.slice(0,6)+i,points:[0,0,1,1]}))}]}]) {
    assert.equal(compile(bad).ok,false);
  }
});

test('studio lighting changes only the rendered backdrop and shading, never the ID masks',()=>{
  const recipe=make('finish(story)',face+ink,hair);
  const options={width:132,height:148,views:['front','three-quarter']};
  const raw=renderViews(recipe,options);
  const studio=renderViews(recipe,{...options,studio:true});
  assert.ok(raw.ok && studio.ok);
  assert.equal(studio.views.length,2);
  for(const [i,view] of studio.views.entries()) {
    assert.notEqual(view.data,raw.views[i].data);
    assert.deepEqual(view.visibility,raw.views[i].visibility);
  }
  assert.equal(renderViews(recipe,{...options,studio:'yes'}).ok,false);
});

test('per-part ink survives JSON and a replayed hinge retains its moving subtree',()=>{
  const demo=JSON.parse(readFileSync(new URL('../src/data/psx/flash-assemblies.json',import.meta.url))).lamp;
  const {design}=object(demo.reply.program);
  const animated=compileWorkshop('arm2 | fold(4,z,joint2,-30)',design);
  const painted={...animated,finish:'story'};
  assert.deepEqual(compile(animated).joints,compile(painted).joints);
  const glb=exportGLB(painted);
  assert.ok(glb.ok && glb.stats.textures>0);
  assert.deepEqual(glb.glb,exportGLB(JSON.parse(JSON.stringify(painted))).glb);
  assert.deepEqual(inspect(animated).issues,inspect(painted).issues);
});

test('the editor keeps the author program for visual reviews and records the local choice exactly once',()=>{
  const original=actor([face+ink,hair]),first=initialFinish(original);
  assert.equal(first.design.finish,'psx');
  assert.equal(initialFinish(original,{brief:'En colores planos'}).design.finish,'plain');
  assert.equal(initialFinish(original,{trial:{}}),original);
  assert.equal(initialFinish(original,{trial:{finish:'story'},override:'ink'}).design.finish,'story');
  assert.equal(withFinish(first,'bogus'),first);
  const later=withFinish(first,'story');
  assert.equal(later.design.finish,'story');
  assert.deepEqual(reviewSource(later),reviewSource(original));
  const program=workshopProgram(workshopProgram(later.program,'psx'),'story');
  assert.equal(program.match(/finish\(/g).length,1);
  assert.equal(compileWorkshop(program).finish,'story');
  assert.equal(initialFinish(original,{base:later}).design.finish,'story');
  assert.equal(first.design.finish,'psx');
});

test('small details are exposed in projection without touching offsets, gaps or animations',()=>{
  const parts=['body=form(.8,.66,.5,.5,.7)', 'coat=form(.96,.96,.78,1,.62) | top(body) | inset()',
    'collar=ring(.47,.13,.43) | top(body)', 'head=form(.55,.53,.52,.65,.82) | top(collar)'+ink,
    'hair=drape(head,.67,.4)'];
  const raised=actor(parts);
  assert.equal(raised.design.parts[3].attach.to,'coat');
  assert.equal(raised.original.parts[3].attach.to,'collar');
  assert.equal(raised.originalProgram,parts.join('\n'));
  assert.ok(raised.program.includes('top(coat)'));
  assert.ok(!raised.warnings.length);
  assert.deepEqual(actor(raised.program).design,raised.design);
  for(const end of [' | gap(.01)',' | move(.01,0,0)']) {
    const variant=actor(parts.map((l,i)=>i===3?l+end:l));
    assert.equal(variant.design.parts[3].attach.to,'collar');
  }
  const overlays=actor(['mask=sphere(1.2)','eyes=spot(mask,.36,.15,.4,.5) | pair()',
    'pupil=spot(mask,.36,.15,.12,.19) | pair()']);
  assert.equal(overlays.design.parts[2].attach.to,'eyes');
  assert.equal(overlays.original.parts[2].attach.to,'mask');
  const box=object(['case=box(2)','plate=box(1.2,.7,.14) | front(case,.12,.08)',
      'badge=box(.44,.16,.03) | front(case)']);
  assert.equal(box.design.parts[2].attach.to,'plate');
  assert.equal(box.original.parts[2].attach.to,'case');
});

test('mirrored copies preserve asymmetric descendants, names and the original program',()=>{
  const lines=['base=form(1,1,.92,.79,.7)','left=sphere(.28) | top(base,-.64,.1) | inset()',
    'right=left | pair()','button=sphere(.06) | top(left,.21,.6) | inset()',
    'other=button | pair()'];
  const plan=actor(lines);
  assert.equal(plan.design.parts[2].mirror,undefined);
  assert.equal(plan.design.parts[4].attach.to,'right');
  assert.deepEqual(plan.design.parts.map(p=>p.name),['base','left','right','button','other']);
  assert.equal(compile(plan.original).pieceCount,7);
  assert.equal(compile(plan.design).pieceCount,5);
  assert.deepEqual(plan.warnings,[]);
  assert.deepEqual(actor(plan.program).design,plan.design);
});

test('trim follows the actual waist with an editable buckle, leaving a shelf alone',()=>{
  const lines=['coat=form(1,1,.7,.7,.51,.06)','belt=box(1.06,.1,.76) | at(0,-.25,0) | paint(#492E1A)',
    'buckle=bevel(.14,.08,.04) | front(belt)'];
  const p=actor(lines);
  assert.equal(p.design.parts[1].shape,'band');
  assert.equal(p.design.parts[2].attach.to,'belt');
  assert.equal(p.original.parts[1].shape,'box');
  assert.deepEqual(actor(p.program).design,p.design);
  for(const change of [s=>s.replaceAll('belt','shelf'),s=>s.replace('at(0,','at(.3,')])
    assert.equal(actor(lines.map(change)).design.parts[1].shape,'box');
});

test('discs and tiles respect their face and align across a curved support',()=>{
  const lines=['core=form(1.9,1.9,4.4,.68,.82,.16)',
    'first=disc(core,left,.68,-.92,.88,.36) | inset() | pair()',
    'second=disc(core,left,-.68,-92,.88,.36) | inset() | pair()',
    'window=tile(core,right,.12,.22,.35,.21) | print(sign,ID)'];
  const edits=[],p=object(lines,edits);
  assert.equal(p.design.parts[3].print.face,'right');
  assert.equal(p.design.parts[2].attach.align[1],-.92);
  assert.deepEqual(p.design.parts[1].rotation,[0,0,90]);
  assert.ok(edits.some(s=>s.includes('-92')));
  assert.equal(compile(p.design).pieceCount,6);
  assert.throws(()=>object(lines.filter((_,i)=>i!==1)));
  assert.throws(()=>object(lines.map(s=>s.replace(',-92,',',-93,'))));
  const q=object(['core=bevel(1.9,.82,4.2)',
    'discA=disc(core,left,.62,-.95,.72,.26) | inset() | pair()',
    'discB=disc(core,left,.62,-.95,.42,.28) | pair()']);
  assert.equal(q.design.parts[2].attach.center,true);
  assert.equal(q.original.parts[2].attach.center,undefined);
  const a=compile(q.design).layout;
  assert.deepEqual(a[1].center,a[2].center);
});

test('repeated controls use panel dimensions only when both circular faces have room',()=>{
  const front=['body=bevel(2,2,.4)',
    'btnA=cylinder(.23,.23,.09) | front(body,-.45,.1) | rotate(90,0,0) | paint(#F234AC)',
    'btnB=cylinder(.23,.23,.09) | front(body,.45,-.1) | rotate(90,0,0) | paint(#039DC0)'];
  const edits=[],p=object(front,edits);
  assert.deepEqual(p.original.parts[1].size,[.23,.23,.09]);
  assert.deepEqual(p.design.parts[1].size,[.23,.09,.23]);
  assert.equal(edits.filter(f=>f.includes('plano del panel')).length,2);
  assert.deepEqual(compile(p.design).layout[2].size,[.23,.23,.09]);
  assert.deepEqual(object(p.program).design,p.design);
  assert.deepEqual(compileWorkshop(front.join('\n')).parts[1].size,[.23,.23,.09]);
  const side=['plate=box(.5,2,2)',
    'dial1=cylinder(.1,.3,.3) | rotate(0,0,-90) | right(plate,.6,0)',
    'dial2=cylinder(.1,.3,.3) | rotate(0,0,-90) | right(plate,-.6,0)'];
  assert.deepEqual(compile(object(side).design).layout[2].size,[.1,.3,.3]);
  const untouched=[
    front.slice(0,2),
    front.map(s=>s.replace('btn','ovalButton')),
    front.map(s=>s.replace('90,0,0','58,0,0')),
    front.map(s=>s.replace('.45,.1','.04,.01').replace('.45,-.1','.04,-.01')),
    [...front,'markA=box(.04) | front(btnA)'],
    [...front,'strap=rod(btnA,btnB,.03)'],
    [...front,'body | spin(3s,y,self)']
  ];
  for(const rows of untouched) assert.deepEqual(object(rows).design.parts[1].size,[.23,.23,.09],rows.join('\n'));
});

test('curve mounts use the local bounds and a named face refines only one connector endpoint',()=>{
  const input=['case=bevel(1.8,.85,1.33)','clip=box(.35,.25,.19) | back(case)',
    'handle=curve(.05,-.2,0,2,.22,0,2) | top(case)',
    'pin=beam(case,clip,.07) | back(case,-.5,.1)'];
  const recipe=make(...input);
  assert.deepEqual(recipe.parts[3].from,{to:'case',face:'back',align:[-.5,.1]});
  assert.equal(compile(recipe).layout[2].center[2],0);
  assert.throws(()=>make(...input,'wrong=beam(case,clip,.07) | front(handle)'));
  const free=make('wire=curve(.06,-.2,0,1.2,.2,0,1.2) | at(0,0,.4)');
  assert.equal(compile(free).layout[0].center[2],1.6);
});

test('bevel, torus, wedge and concave extruded trims are closed, oriented and have positive volume',()=>{
  for(const source of ['bevel(1,.8,.42)','ring(1,1,.34)','wedge(1,.7,.8)',
    'extrude(1,1,.3,0,0,1,0,1,1,.64,1,.64,.35,.35,.35,.35,1,0,1)']) {
    const recipe=make('core='+source,'trim=band(core,.22,.69,.012)');
    const {vertices,faces}=compileObject(recipe).pieces[1].geometry;
    assert.ok(vertices.length>0 && faces.length>4);
    let volume=0;
    const edges=new Map();
    for(const f of faces) {
      const [a,b,c]=f.map(k=>new Vector3(...vertices[k]));
      const area=b.clone().sub(a).cross(c.clone().sub(a)).lengthSq();
      assert.ok(area>1e-18,source+' · degenerate triangle');
      volume+=a.dot(b.cross(c))/6;
      for(let i=0;i<3;i++) {
        const u=f[i],v=f[(i+1)%3],pair=Math.min(u,v)+'/'+Math.max(u,v);
        edges.set(pair,[...(edges.get(pair)??[]),Math.sign(v-u)]);
      }
    }
    assert.ok(volume>0,source+' · orientation');
    for(const e of edges.values()) assert.deepEqual(e.sort(),[-1,1],source);
  }
});

test('normalization is narrow, literal and never runs a truncated or executable program',()=>{
  const plan=actor([face,'eyeArt=eyes(#206060,.38,.1,.35,.32)','lips=mouth(#760011,-.35,.4,.1)',
    'nose=ink(#663333,0,0,.03,.04,-.2)',hair]);
  assert.equal(plan.design.parts[0].marks.length,3);
  assert.equal(plan.design.parts[0].marks[2].points[0],.032);
  const rows=[face,'e=eyes(#206060,.38,.1,.35,.32)','lip=mouth(#760011,-.35,.4,.1)','link=rod(e,head,.05)'];
  assert.throws(()=>actor(rows));
  for (const bad of ['{"a":42, "b":', '{"a":1 .2}', '{"a":1} run()', '{"a":"bad"]]}',
      '{"name":"foo" and exec()", "program":[]}', '{"a":"bad"],"b":"bad"],"x":1}'])
    assert.throws(()=>readDirectJSON(bad),SyntaxError);
  const exact=readDirectJSON('{"a":[.4,-.23],"n":".3, -.7"],"b":false}');
  assert.deepEqual(exact.value,{a:[.4,-.23],n:'.3, -.7',b:false});
  assert.ok(exact.adjusted);
  assert.deepEqual(readDirectJSON('{"name":"Camper "70","program":["shell=box(1)"]}').value,
    {name:'Camper "70',program:['shell=box(1)']});
});

test('partial recovery is explicit, bounded and cannot fabricate a missing foundation',()=>{
  const valid=['case=box(1)','base=box(1,.1,1) | bottom(case)','bulb=sphere(.13) | top(case)',
    'keys=box(.22,.08,.1) | front(case)','tip=box(.08,.02,.1) | top(keys)',
    'lug=sphere(.08) | left(case)','plug=sphere(.07) | right(case)','slot=box(.35,.06,.02) | back(case)'];
  function partial(program) {
    const source={name:'Partial',program},before=structuredClone(source);
    let cause;
    try{prepareDirect('object',source);}catch(error){cause=error;}
    assert.ok(cause);
    const result=recoverAssembly('object',source,cause);
    assert.deepEqual(source,before);
    return result;
  }
  const bad='rack=beam(case,case,.04)', child='knob=sphere(.05) | top(rack)';
  const r=partial([...valid,bad,child]);
  assert.equal(r.kept,8);
  assert.deepEqual(r.omitted,['rack','knob']);
  assert.deepEqual(object(r.input.program).design.parts,object(valid).design.parts);
  for(const rows of [[bad,...valid],[...valid,bad,child,'third=rod(base,base,.04)'],
    [...valid,bad,'clip=box(.15) | spin(1s,z)'],[...valid,bad,'evil=fetch(https://example.com)']])
    assert.equal(partial(rows),undefined);
});

test('short, purpose-specific prompts keep the example valid and never echo the request',()=>{
  for(const mode of ['set','actor','object'])for(const idea of ['DIN77','DIN77, animado','DIN77, furgoneta']) {
    const s=directInstructions(mode,false,idea);
    assert.ok(s.length<directInstructions(mode).length);
    assert.doesNotMatch(s,/DIN77/);
    const data=JSON.parse(s.slice(s.lastIndexOf('design: ')+8));
    assert.ok(prepareDirect(mode,data));
  }
  assert.match(directInstructions('object',false,'una furgoneta'),/Road vehicles/);
  assert.doesNotMatch(directInstructions('object',false,'una lupa'),/Road vehicles/);
});

test('painted Flash recordings reproduce original inputs, distinct assemblies and explicit recovery paths',()=>{
  const examples=JSON.parse(readFileSync(new URL('../src/data/psx/flash-finishes.json',import.meta.url)));
  assert.deepEqual(Object.keys(examples).sort(),Object.keys(paintTrials).sort());
  for(const [id,trial] of Object.entries(examples)) {
    const {profile,raw,reply}=trial, original=structuredClone(trial);
    assert.equal(profile,paintTrials[id]);
    let input=reply ?? readDirectJSON(raw).value;
    if(id==='camera' || id==='camper') {
      let cause;
      try{prepareDirect(profile,input);}catch(error){cause=error;}
      assert.ok(cause,id);
      if (id==='camera') {
        const {choices}=supportChoices(input,cause);
        assert.equal(choices[0].to,'sideLug');
        input=choices[0].input;
      } else {
        const result=recoverAssembly(profile,input,cause);
        assert.deepEqual(result.omitted,['stripe','rack','paddle','handle']);
        assert.deepEqual([result.kept,result.total],[22,26]);
        input=result.input;
      }
    }
    const plan=initialFinish(prepareDirect(profile,input),{trial});
    if(profile==='set') {
      assert.equal(plan.args.items.length,id==='stall'?25:38);
      assert.equal(plan.command,'compose_set');
    } else {
      const expected={fox:[31,42],explorer:[28,34],camera:[23,23],camper:[22,31]};
      const baked=compile(plan.design);
      assert.deepEqual([plan.design.parts.length,baked.pieceCount],expected[id]);
      assert.equal(plan.design.finish,trial.finish);
      const program=editableWorkshop(plan.program,plan.design);
      assert.deepEqual(compileWorkshop(program).parts,plan.design.parts);
      assert.deepEqual(exportGLB({name:plan.design.name,program}).glb,exportGLB(plan.design).glb);
      if(id==='fox'){
        assert.match(program,/^origin\(/m);
        assert.equal(program.split('\n').filter(l=>l.startsWith('tailTip')).length,1);
        assert.equal(reviewSource(plan).program.includes('origin('),false);
      }
      assert.deepEqual(plan.warnings,[]);
      assert.ok(baked.materials.some(m=>m.texture));
      if(id==='camper'){
        const mount=name=>plan.design.parts.find(p=>p.name===name).attach.to;
        assert.equal(mount('headlight'),'hull');
        assert.equal(mount('tailRim'),'hull');
        assert.equal(mount('plate'),'bumperF');
        assert.equal(mount('windscreen'),'cabin');
        assert.equal(prepareDirect(profile,{...input,program:plan.program}).program,plan.program);
      }
    }
    assert.deepEqual(trial,original);
  }
});

test('parametric portraits and shoes are variable, bounded, editable lofts and keep authored marks',()=>{
  const makePerson=(jaw,cheek,box,rise)=>make('finish(psx)',
    'head=portrait(.7,.82,.59,'+[jaw,cheek,box].join(',')+') | paint(#F2BA92)'+ink,
    'hair=drape(head,.67,.53) | paint(#512044)',
    'foot=shoe(.46,.51,.56,'+rise+',.68) | bottom(head) | paint(#773D2B)');
  const a=makePerson(0,.1,.23,0),b=makePerson(1,.95,.8,1);
  assert.equal(a.parts[0].material,'skin');
  assert.equal(a.parts[2].material,'leather');
  assert.equal(a.parts[1].boxiness,a.parts[0].boxiness);
  assert.ok(a.parts[0].sections[0][1]<b.parts[0].sections[0][1]);
  assert.ok(a.parts[0].sections[3][1]<b.parts[0].sections[3][1]);
  assert.ok(a.parts[2].sections[3][0]<b.parts[2].sections[3][0]);
  for(const entry of [a,b]) {
    const m=compile(entry);
    assert.ok(m.ok);
    assert.equal(m.pieceCount,3);
    assert.equal(mapFor(m,'head').palette.length,16);
    assert.ok(mapFor(m,'head').palette.includes('#265549'));
    assert.deepEqual(exportGLB(entry).glb,exportGLB(JSON.parse(JSON.stringify(entry))).glb);
  }
  for(const bad of ['portrait(.7,.82,.59,1.1)','portrait(.7,.82,.59,0,0,-1)','shoe(.7,.82,.59,1.1)','shoe(.7,.82,.59,.1,.15)'])
    assert.throws(()=>make('part='+bad));
});

test('facial and sleeve corrections preserve the payload and reject offset or single-arm poses',()=>{
  const rows=[
    'chest=form(.94,1,.6,.77,.71) | paint(#235997)',
    'face=bevel(.72,.76,.62) | top(chest) | paint(#E8B378) | eyes(#235782,.39,.09,.38,.28) | mouth(#BE6543,-.37,.42,.14)',
    'fringe=drape(face,.65,.1) | paint(#392D50)',
    'ears=sphere(.13) | at(-.35,.07,0) | pair() | paint(#E8B378)',
    ...['left','right'].flatMap((side,i)=>[
      'shoulder'+i+'=sphere(.22) | '+side+'(chest,0,.61) | surface()',
      'wrist'+i+'=sphere(.2) | '+side+'(shoulder'+i+') | paint(#E8B378)',
      'sleeve'+i+'=rod(shoulder'+i+',wrist'+i+',.16,.14) | paint(#235997)']),
    'case=bevel(.28,.22,.21) | bottom(wrist0)',
  ];
  const plan=actor(rows);
  assert.match(plan.program,/face=portrait/);
  assert.match(plan.program,/left\(face,0,0.18421\) \| inset\(\)/);
  assert.match(plan.program,/wrist0=.*move/);
  assert.match(plan.program,/wrist1=.*move/);
  assert.ok(plan.originalProgram.includes(rows[3]));
  assert.equal(plan.design.parts.at(-1).attach.to,'wrist0');
  assert.deepEqual(plan.warnings,[]);
  assert.equal(actor(plan.program).program,plan.program);
  const moved=actor(rows.map(l=>l.startsWith('wrist1=')?l+' | move(0,.15,.09)':l));
  assert.doesNotMatch(moved.program,/wrist0=.*move/);
  assert.doesNotMatch(actor(rows.slice(0,7)).program,/wrist0=.*move/);
  const robot=actor(rows.map(l=>l.replaceAll('E8B378','D9B6B1').replace('face=bevel','mask=box')
    .replace('drape(face','drape(mask')));
  assert.doesNotMatch(robot.program,/portrait\(|wrist0=.*move/);
});

test('only clear a busy window with two wheel axles, positive evidence and room on the lower face',()=>{
  const base=`body=bevel(2,1,3.8)
cab=bevel(1.7,.85,2.9) | top(body)
port=tile(cab,front,0,0,1.35,.67) | material(glass)
first=disc(body,right,-.6,-.85,.58,.21) | inset() | pair()
second=disc(body,right,.6,-.85,.58,.21) | inset() | pair()
lights=disc(cab,front,.7,-.66,.35,.08) | pair()`;
  const run=program=>prepareDirect('object',{name:'View',program});
  for(const face of ['front','back']){
    const program=base.replaceAll('front',face);
    const plan=run(program),p=plan.design.parts.at(-1);
    assert.equal(p.attach.to,'body');
    assert.equal(p.attach.face,face);
    assert.equal(plan.originalProgram,program);
    assert.equal(run(plan.program).program,plan.program);
    assert.deepEqual(plan.warnings,[]);
  }
  for(const program of [
    base.replace('lights=','knobs='),
    base.replace('material(glass)','material(paper)'),
    base.replace('1.35,.67','.7,.67'),
    base.replace(',1,3.8)',',.27,3.8)'),
    base+' | move(0,0,.1)',
    base.replace(/second=.*\n/,''),
    base.replace('right,.6','right,-.32'),
    base+'\nother=tile(body,front,0,0,1.35,.5)'
  ])assert.match(run(program).program,/(lights|knobs)=disc\(cab,front/);
});

test('the five archived workshops reproduce the fitted meshes, including rounded sweep stops',()=>{
  const archive=JSON.parse(readFileSync(new URL('../src/data/psx/object-plans.json',import.meta.url)));
  assert.ok(archive['flash-pez']);
  for(const [id,{program,design}] of Object.entries(archive)) {
    const local=editableWorkshop(program,design);
    const expected=exportGLB(design);
    assert.ok(expected.glb?.length,id);
    assert.ok(expected.glb.equals(exportGLB({name:design.name,program:local}).glb),id);
  }
});

test('a rotated tire has one inferred contact height before and after paint, without rounding authored origins',()=>{
  const rig=['body=box(1,.4,1) | at(0,.62,0)',
    'wheel=cylinder(.66,.3,.66) | rotate(0,0,90) | at(.66,.42,0)'];
  const fitted=object(rig), painted=object(['finish(psx)',...rig]);
  assert.deepEqual(fitted.changes,['wheel']);
  assert.equal(fitted.design.origin[1],.09);
  assert.deepEqual(painted.design.origin,fitted.design.origin);
  const authored=object(['origin(0,.08999999999999991,0)',...rig]);
  assert.deepEqual(authored.design.origin,[0,.08999999999999991,0]);
});

test('fixed workshop origins accept exactly three finite coordinates at the root',()=>{
  const rig='plate=box(1,.4,.6)';
  const model=compileWorkshop('origin(.5,-.2,0)\n'+rig);
  assert.deepEqual(model.origin,[.5,-.2,0]);
  for(const entry of ['origin(1,2)','origin(0,0,1001)','origin(0,-Infinity,0)',
      'origin(1,0,2,3)','module wheel\norigin(0,0,0)\naxle=box(.2)\nend'])
    assert.throws(()=>compileWorkshop(entry+'\n'+rig),entry);
});

test('a loose ring can share the cap of one matching disc, including side panels',()=>{
  for(const side of ['front','right','back','left']){
    const lines=['core=form(2,2,2,.61,.78,.23)',
      'lens=disc(core,'+side+',.66,.35,.32,.11) | pair()',
      'rim=ring(.38,.08,.38) | '+side+'(core,.66,.35) | pair()'];
    const p=object(lines);
    assert.deepEqual(p.warnings,[]);
    assert.equal(p.design.parts[2].attach.to,'lens');
    assert.equal(p.design.parts[2].attach.center,true);
    assert.deepEqual(p.original.parts[2].size,[.38,.08,.38]);
    assert.deepEqual(object(p.program).design,p.design);
    assert.equal(compile(p.design).pieceCount,5);
    for(const change of [line=>line.replace('.66','.47'),line=>line+' | move(0,.04,0)',
      line=>line.replace('.38,.08,.38','.57,.08,.57')]){
      const other=object([lines[0],lines[1],change(lines[2])]);
      assert.notEqual(other.design.parts[2].attach.to,'lens');
    }
  }
});

test('a coat must hide the mouth and both eyes before it can become a face support',()=>{
  const rows=['coat=box(1,.62,.76) | at(0,.31,0)',
    'head=form(.52,.46,.42,.72,.84) | at(0,.57,0)',
    'eyes=spot(head,-.43,.2,.17,.19) | pair()',
    'mouth=stroke(head,.036,-.17,-.28,0,-.32,.17,-.28)',
    'hat=bevel(.56,.15,.46) | top(head)'];
  const p=actor(rows);
  assert.deepEqual(p.original.parts[1].at,[0,.57,0]);
  assert.deepEqual(p.design.parts[1].attach,{to:'coat',face:'top'});
  const before=compile(p.original),after=compile(p.design);
  assert.equal(after.triangles,before.triangles);
  for(const [k,row] of after.layout.entries()){
    const dy=row.center[1]-before.layout[k].center[1];
    assert.ok(Math.abs(dy-(k===0?0:.28))<.00001);
  }
  assert.deepEqual(actor(p.program).design,p.design);
  for(const program of [
    rows.map(line=>line.replace('coat','scarf')),
    rows.map(line=>line.replace('at(0,.57,0)','at(0,.69,0)')), // hidden lips alone
    rows.map(line=>line.replace('at(0,.57,0)','at(.12,.57,0)')),
    rows.map(line=>line.replace(' | pair()','')),
    [...rows,'visor=box(.2,.08,.04) | front(head)'],
    [...rows,'hat | spin(2s,y,self)']
  ]) assert.equal(actor(program).design.parts[1].attach,undefined,program.join('\n'));
});

test('thin decorations anchor to a band on their own tilted panel without crossing explicit offsets',()=>{
  const card=['panel=bevel(.64,.48,.025) | rotate(8,0,-4)','sky=band(panel,.62,.8)',
    'sun=sphere(.13) | front(panel,-.14,.12)',
    'hill=profile(.54,.28,.03,.9,.55,.2) | front(panel,0,-.2)'];
  const p=object(card);
  assert.deepEqual(p.warnings,[]);
  assert.deepEqual(p.design.parts[2].at,p.design.parts[3].at);
  assert.ok(p.design.parts[2].at[2]<-.02);
  assert.deepEqual(p.original.parts.slice(0,2),p.design.parts.slice(0,2));
  assert.deepEqual(object(p.program).design,p.design);
  const explicit=card.map(line=>line.includes('front(')?line+' | move(0,0,.03)':line);
  assert.deepEqual(object(explicit).design.parts[2].at,[0,0,.03]);
});

test('recover a buried coincident pair with symmetric irises, but honor visible eyes and top mounts',()=>{
  const {frog}=JSON.parse(readFileSync(new URL('../src/data/psx/flash-assemblies.json',import.meta.url)));
  const raw=structuredClone(frog.reply),plan=prepareDirect('actor',raw);
  const original=plan.originalProgram;
  assert.equal(compile(plan.original).pieceCount-compile(plan.design).pieceCount,1);
  assert.deepEqual(plan.design.parts.map(p=>p.name),plan.original.parts.map(p=>p.name));
  assert.equal(plan.warnings.some(w=>w.code==='COINCIDENT'),false);
  assert.match(original,/on\(head,-\.01,/);
  assert.match(plan.program,/pupil=spot\(eyeL,.*pair\(head\)/);
  assert.match(plan.program,/cheek=sphere.*mark\(head,/);
  assert.deepEqual(frog.reply,raw);
  assert.deepEqual(prepareDirect('actor',reviewSource(plan)).design,plan.design);
  const pieces=compile(plan.design).pieces;
  const centers=name=>pieces.filter(o=>o.part===name).map(p=>p.transform.position);
  const [[x]]=centers('head');
  for(const name of ['pupil','glint','cheek']){
    const [[a,y,z],[b,h,d]]=centers(name);
    assert.ok(Math.abs((a+b)*.5-x)<.0001 && Math.abs(a-b)>.24);
    assert.ok(Math.hypot(y-h,z-d)<.0001);
  }
  for(const program of [
    original.replaceAll('on(head,','top(head,'),
    original.replace(/^(?:hat|hatband|brim)=.*\n/gm,''),
    original.replace('-.01,.62','-.68,.62'),
    original.replace('eyeL=sphere(.27','eyeL=sphere(.21'),
    original.replace('on(head,-.01,.62)','on(head,-.01,.62) | move(.01,0,0)'),
  ]){
    const candidate=actor(program);
    assert.doesNotMatch(candidate.program,/eyeL=sphere.*mark\(head/);
  }
  assert.doesNotMatch(object(original).program,/eyeL=sphere.*mark\(head/);
});
