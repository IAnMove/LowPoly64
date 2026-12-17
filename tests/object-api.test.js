import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { Box3, Matrix4, Vector3 } from 'three';
import { capabilities, compile, inspect, repair } from '../object-api.js';
import { wheelDesign, bandDesign } from './fixtures/object-bridge.js';

const approx = (v, expected, eps = 2e-6) => assert.ok(Math.abs(v-expected) < eps, v + ' vs ' + expected);
const row = (result, id) => result.layout.find((r) => r.name === id);
const part = (result, name) => result.pieces.find((r) => r.id === name);
const valid = (result) => {
  assert.equal(result.ok, true, JSON.stringify(result.issues));
  return result;
};

test('clean ESM import, offline review and workshop repair do not need a browser, a network or project cwd', () => {
  const url = (s) => JSON.stringify(new URL(s, import.meta.url).href);
  const stdout = execFileSync(process.execPath, ['--input-type=module','-e', `
    // Three checks typeof window to detect its environment. Keep it absent.
    if (typeof window !== 'undefined') throw new Error('Expected a clean Node host');
    for (const key of ['localStorage','document','Image','WebGLRenderingContext']) {
      Object.defineProperty(globalThis, key, { get() { throw new Error('Editor dependency ' + key) } });
    }
    globalThis.fetch = () => { throw new Error('Network access') };
    const api = await import(${url('../object-api.js')});
    const { buildObject, inspectObject, disposeObject } = await import(${url('../src/modules/objects/object-review.js')});
    const { repairObject } = await import(${url('../src/modules/objects/workshop-repair.js')});
    const g = buildObject({template:'fan'});
    console.log(inspectObject(g).pieces, typeof repairObject, api.compile({template:'fan'}).triangles);
    disposeObject(g);
  `], { encoding: 'utf8', cwd: new URL('../src', import.meta.url) });
  assert.equal(stdout.trim(), '40 function 792');
});

test('catalog recipes and all components are deterministic and editable, with distinct identities and measured transforms', () => {
  const index = capabilities({ schema: true });
  assert.ok(index.schema.$defs.part && index.templates.length >= 17 && index.components.length >= 40);
  assert.equal(index.faces.length, 6);
  assert.equal(index.coordinates.up, '+Y');
  assert.equal(index.coordinates.front, '+Z');
  assert.equal(index.version, 1);
  assert.equal(new Set(index.templates.map((t) => t.id)).size, index.templates.length);
  for (const family of index.families) {
    assert.ok(family.examples.length >= 2, family.id);
    for (const example of family.examples) {
      const first = valid(compile(example));
      const second = valid(compile(JSON.parse(JSON.stringify(example))));
      assert.deepEqual(first, second, family.id);
      assert.equal(first.pieces.length, first.pieceCount);
      assert.equal(first.design.format, 'retrovisor-object');
      assert.ok(!first.design.template);
      assert.equal(new Set(first.pieces.map((p) => p.id)).size, first.pieces.length);
      const measured = new Box3();
      for (const piece of first.pieces) {
        const { mesh, transform } = piece;
        const matrix = new Matrix4().fromArray(transform.matrix);
        for (const v of mesh.vertices) measured.expandByPoint(new Vector3(...v).applyMatrix4(matrix));
        assert.equal(piece.triangles, mesh.triangles.length);
        assert.ok(mesh.triangles.every((t) => t.length === 3 && t.every((j) => Number.isInteger(j) && j >= 0 && j < mesh.vertices.length)));
        assert.ok(first.materials.some((mat) => mat.id === piece.material && mat.color === piece.color));
      }
      assert.equal(first.triangles, first.pieces.reduce((sum, p) => sum + p.triangles, 0));
      assert.deepEqual(measured.max.toArray(), first.bounds.max);
      assert.deepEqual(measured.min.toArray(), first.bounds.min);
      assert.deepEqual(first.bounds, valid(compile(first.design)).bounds);
      assert.deepEqual(first.views.map((v) => v.id).sort(), ['back','front','profile','three-quarter']);
      assert.deepEqual(first.issues, []);
    }
  }
  for (const t of index.templates) {
    const report = valid(inspect({ template:t.id, parameters:t.defaults }));
    assert.deepEqual(report.issues, [], t.id);
    assert.deepEqual(report.layout.map((p) => p.name), t.parts);
    assert.ok(t.anchors.length && t.paletteSlots.length);
  }
  for (const c of index.components) {
    const report = valid(inspect({ name: c.id, parts: [{ name: 'sample', use: c.id }] }));
    assert.equal(report.triangles, c.triangles);
    assert.ok(c.pins.length && c.anchors.top.length === 3);
  }
  index.templates[0].parts.length = 0;
  assert.ok(capabilities().templates[0].parts.length);
});

test('an offset wheel closes against the real side of a support without shifting the assembly or deliberate clearance', () => {
  const original = structuredClone(wheelDesign);
  const base = valid(compile(original));
  const issue = valid(inspect(original)).issues.find((i) => i.code === 'MOUNT_GAP');
  assert.equal(issue.path, '/parts/1/at');
  assert.equal(issue.piece, 'tire');
  assert.equal(issue.severity, 'warning');
  approx(issue.measure.value, 0.03);
  assert.equal(valid(repair(original, { gapTolerance: 0.02 })).changes.length, 0);
  assert.equal(valid(repair(original, { parts: ['sensor'] })).changes.length, 0);
  const result = valid(repair(original, { gapTolerance: 0.031 }));
  assert.deepEqual(original, wheelDesign);
  assert.deepEqual(result.changes.map((c) => c.piece), ['tire']);
  assert.deepEqual(result.pending, []);
  const after = valid(compile(result.design));
  assert.deepEqual(part(base, 'chassis'), part(after, 'chassis'));
  assert.deepEqual(part(base, 'sensor'), part(after, 'sensor'));
  assert.deepEqual(row(base,'tire').attach, row(after,'tire').attach);
  approx(part(after, 'tire__tire').bounds.min[0], part(after, 'chassis').bounds.max[0]);
  approx(part(after, 'chassis').bounds.min[0] - part(after, 'sensor').bounds.max[0], 0.02);
  assert.deepEqual(valid(repair(result.design)).changes, []);
  assert.equal(after.joints[0].axis, 'x');
  assert.deepEqual(after.joints[0].range, [0,360]);
  assert.equal(after.joints[0].pieces.length, 3);
  assert.deepEqual(after.joints[0].pivot, row(after,'tire').worldCenter);
});

test('symmetric repeated wheels close a single shared gap on both sides of an off-center chassis',()=>{
  const rig=structuredClone(wheelDesign);
  rig.parts.pop();
  Object.assign(rig.parts[1],{mirror:'x',mirrorAbout:'chassis',at:[.03,0,-.8],
    repeat:{count:2,step:[0,0,1.6]}});
  rig.motion.independent=true;
  const before=valid(compile(rig));
  assert.equal(before.issues.find(i=>i.code==='MOUNT_GAP').piece,'tire');
  assert.equal(valid(repair(rig,{gapTolerance:.02})).changes.length,0);
  const fitted=valid(repair(rig));
  assert.deepEqual(fitted.changes.map(c=>c.piece),['tire']);
  assert.deepEqual(fitted.pending,[]);
  const after=valid(compile(fitted.design));
  assert.deepEqual(after.pieces[0],before.pieces[0]);
  assert.equal(after.joints.length,4);
  const wheels=after.pieces.filter((m)=>m.id.endsWith('__tire'));
  assert.equal(wheels.length,4);
  wheels.forEach((wheel,i)=>approx(i%2 ? wheel.bounds.max[0] : wheel.bounds.min[0],
    i%2 ? after.pieces[0].bounds.min[0] : after.pieces[0].bounds.max[0]));
  const asymmetric=structuredClone(rig);
  delete asymmetric.parts[1].mirrorAbout;
  assert.equal(valid(repair(asymmetric)).changes.length,0);
});

test('a contact offset on a named flat surface can be fixed without substituting a neighboring pin',()=>{
  const input={name:'panels',modules:[{name:'carriage',parts:[
    {name:'body',shape:'box',size:[4,3,1]},
    {name:'plate',shape:'box',size:[1,1,.08],attach:{to:'body',face:'front'}},
    {name:'handle',shape:'box',size:[.2,.3,.28],attach:{to:'body',face:'front'},at:[1,0,0]},
  ]}],parts:[
    {name:'host',use:'carriage'},
    {name:'tag',shape:'box',size:[.5,.4,.05],color:'trim',at:[0,0,.03],
      attach:{to:'host',pin:'plate',surface:true,face:'front'}},
  ]};
  const fixed=valid(repair(input));
  assert.equal(fixed.changes[0].code,'MOUNT_GAP');
  assert.deepEqual(fixed.design.parts[1].at,[0,0,0]);
  const out=valid(compile(fixed.design));
  approx(part(out,'host__plate').bounds.max[2],part(out,'tag').bounds.min[2]);
  input.parts[1].attach.gap=.01;
  assert.equal(valid(repair(input)).changes.length,0);
});

test('automatic band fitting does not erase explicit artwork',()=>{
  const printed={name:'painted',parts:[
    {name:'body',shape:'pyramid',size:[2,2,2]},
    {name:'logo',shape:'box',size:[1,.32,1],print:{pattern:'sign',text:'FARO'}},
  ]};
  const result=valid(repair(printed));
  assert.deepEqual(result.design.parts[1],printed.parts[1]);
  assert.equal(result.pending.find(i=>i.code==='BAND_EMBEDDED')?.piece,'logo');
});

test('a laterally rotated wheel can be inferred from absolute coordinates and a hollow frame is never filled', () => {
  const base = { name:'slab', shape:'box', size:[2,2,2] };
  const wheel = { name:'wheel', use:'wheel', rotation:[0,90,0], at:[1.21,0,0] };
  const original = { name:'absolute', parts:[base,wheel] };
  const result = valid(repair(original));
  assert.equal(result.changes.length, 1);
  approx(result.design.parts[1].at[0],1.18);
  const frame = { name:'slab', shape:'extrude', size:[2,2,0.2], rotation:[0,90,0],
    outline:[[-1,-1],[1,-1],[1,1],[-1,1]], holes:[[[-0.8,-0.8],[-0.8,0.8],[0.8,0.8],[0.8,-0.8]]] };
  const empty = { name:'open', parts:[frame, { ...wheel, at:[0.31,0,0] }] };
  assert.equal(valid(repair(empty)).changes.length, 0);
});

test('an embedded stripe becomes a closed surface band with stable names and measured conical slopes', () => {
  const before = valid(compile(bandDesign));
  const issue = before.issues.find((i) => i.code === 'BAND_EMBEDDED');
  approx(issue.measure.value, 0.08);
  assert.equal(valid(repair(bandDesign, {bandTolerance:0.03})).changes.length, 0);
  const fixed = valid(repair(bandDesign));
  assert.equal(fixed.design.parts[1].shape, 'band');
  assert.deepEqual(fixed.design.parts[1].range, [0.42,0.58]);
  assert.equal(bandDesign.parts[1].shape, 'cylinder');
  assert.deepEqual(fixed.pending, []);
  const after = valid(compile(JSON.parse(JSON.stringify(fixed.design))));
  assert.deepEqual(after.pieces.map((p) => p.id), before.pieces.map((p) => p.id));
  const stripe = part(after, 'stripe');
  const tower = part(after, 'tower');
  assert.equal(stripe.color, '#fff2d6');
  const edgeUse = new Map();
  for (const f of stripe.mesh.triangles) {
    const [a,b,c] = f.map((i) => new Vector3(...stripe.mesh.vertices[i]));
    assert.ok(b.sub(a).cross(c.sub(a)).length() > 1e-8);
    f.forEach((v,i) => {
      const k = [v, f[(i+1)%3]].sort().join('/');
      edgeUse.set(k,(edgeUse.get(k) ?? 0)+1);
    });
  }
  assert.ok([...edgeUse.values()].every((n) => n === 2));
  stripe.mesh.vertices.forEach((v,i) => {
    const p = new Vector3(...v).applyMatrix4(new Matrix4().fromArray(stripe.transform.matrix))
      .sub(new Vector3(...tower.transform.position));
    approx(Math.hypot(p.x,p.z), (1-p.y)/2 + (i % 2 ? fixed.design.parts[1].thickness : 0));
  });
});

test('surface bands keep their local frame on rotated lofts, lathes and adjacent sections', () => {
  for (const shape of capabilities().parameters.band.bodies) {
    const base = { name:'body', shape, size:[1.4,2,1], rotation:[10,25,-40] };
    if (shape === 'extrude') base.outline = [[0,0],[1,0],[1,1],[0,1]];
    if (shape === 'lathe') base.profile = [[0,0],[1,0.2],[0.4,0.4],[0.9,0.8],[0,1]];
    if (shape === 'loft') base.sections = [[0,0.5,0.4],[0.4,1,1,0.1,-0.05],[1,0.5,0.5]];
    const design = { name:shape,parts:[base,{name:'stripe',shape:'band',on:'body',range:[0.14,0.87]}] };
    const out = valid(compile(design));
    assert.deepEqual(out.issues, [],shape);
    assert.ok(part(out,'stripe').mesh.vertices.flat().every(Number.isFinite));
  }
});

test('bands follow chamfered cuboids from their rectangular caps to their octagonal shoulders',()=>{
  assert.ok(capabilities().parameters.band.bodies.includes('bevel'));
  for(const range of [[0,1],[0.12,0.82],[0,0.025],[0.92,1],[0.08,0.14]]){
    const body={name:'shell',shape:'bevel',size:[2,2.8,.56],chamfer:.25};
    const edge={name:'stripe',shape:'band',on:'shell',range,color:'#7E6BFF'};
    const design={name:'case',parts:[body,edge]};
    const out=valid(compile(design));
    const stripe=part(out,'stripe');
    approx(stripe.bounds.min[1]-part(out,'shell').bounds.min[1],2.8*range[0]);
    approx(stripe.bounds.max[1]-part(out,'shell').bounds.min[1],2.8*range[1]);
    const mesh=stripe.mesh;
    const counts=new Map();
    for(const triangle of mesh.triangles){
      const vs=triangle.map(i=>new Vector3(...mesh.vertices[i]));
      const [a,b,c]=vs;
      assert.ok(b.clone().sub(a).cross(c.clone().sub(a)).length()>1e-10,'collapsed face at cap');
      const ids=vs.map(v=>v.toArray().map(x=>x.toFixed(7)).join(','));
      for(let j=0;j<3;j++){
        const key=[ids[j],ids[(j+1)%3]].sort().join(' ');
        counts.set(key,(counts.get(key)||0)+1);
      }
    }
    assert.ok([...counts.values()].every(n=>n===2),'closed band');
  }
  const supported={name:'housing',parts:[
    {name:'body',shape:'wedge',size:[1,1,1]},
    {name:'edge',shape:'band',range:[.2,.7],on:'body'}]};
  assert.ok(capabilities().parameters.band.bodies.includes('wedge'));
  valid(compile(supported));
  const unsupported={name:'hose',parts:[
    {name:'body',shape:'sweep',path:[[0,0,0,.2],[1,1,0,.2]]},
    supported.parts[1]]};
  assert.equal(compile(unsupported).ok,false);
});

test('mirrors about displaced supports, component pins, independent joints and template changes', () => {
  const rover = capabilities().families.at(-1).examples[0];
  rover.parts[0].at[0] = 4;
  const { joints, layout } = valid(compile(rover));
  assert.equal(joints.length, 4);
  assert.equal(layout[1].center[0], 4);
  assert.ok(joints[0].pivot[0] > 0 && joints[1].pivot[0] < 0);
  const design = { name:'pin',parts:[{ name:'disk',use:'wheel' },
    { name:'nut',shape:'box',size:[0.05,0.05,0.04],attach:{to:'disk',pin:'hub',face:'front',self:'back'} }] };
  const assembly = valid(compile(design));
  approx(part(assembly,'nut').bounds.min[2], part(assembly,'disk__hub').bounds.max[2]);
  assert.equal(valid(compile({template:'windmill',parameters:{blades:'6'}})).joints.length,1);
});

test('unknown identifiers, cycles, bounds, unsafe values and geometric expansion return structured errors', () => {
  const cube = { name:'body', shape:'box', size:[1,1,1] };
  const design = (...parts) => ({ name:'case', parts });
  const bad = [
    [{template:'not-a-template'}, 'UNKNOWN_TEMPLATE'],
    [{template:'chest',parameters:{lid:'fish'}}, 'OUT_OF_RANGE'],
    [design({...cube,shape:'constructor'}),'UNKNOWN_SHAPE'],
    [design({name:'x',use:'__proto__'}),'UNKNOWN_COMPONENT'],
    [design({...cube,attach:{to:'x',face:'front'}}),'UNKNOWN_PART'],
    [design({...cube,attach:{to:'body',face:'left'}}),'REFERENCE_CYCLE'],
    [{...design({name:'a',use:'link'}),modules:[{name:'link',parts:[{name:'b',use:'link'}]}]},'REFERENCE_CYCLE'],
    [design({...cube,size:[1,-1,1]}),'OUT_OF_RANGE'],
    [design({...cube,texture:'https://example.invalid/map.png'}),'UNKNOWN_FIELD'],
    [design({...cube,at:[NaN,0,0]}),'INVALID_DATA'],
    [design({...cube,repeat:{count:32,step:[1,0,0]},mirror:'xz',at:[1,1,1]},
            {...cube,name:'b',repeat:{count:32,step:[1,0,0]},mirror:'xz',at:[1,1,1]}),'GEOMETRY_LIMIT'],
    [{version:7,...design(cube)},'UNSUPPORTED_FORMAT'],
    [JSON.parse('{"name":"oops","__proto__":{"bad":true},"parts":[]}'),'INVALID_DATA'],
  ];
  let accessed = false;
  const trap = { get name() { accessed = true; return 'forbidden'; } };
  bad.push([trap,'INVALID_DATA']);
  const cycle = {}; cycle.loop = cycle;
  bad.push([cycle,'REFERENCE_CYCLE']);
  for (const [input, code] of bad) for (const operation of [compile,inspect,repair]) {
    const out = operation(input);
    assert.equal(out.ok,false);
    assert.ok(out.issues.some((issue) => issue.code === code && issue.path.startsWith('/') &&
      issue.severity === 'error' && issue.suggestion), JSON.stringify(out.issues) + ' expected ' + code);
  }
  assert.equal(accessed,false);
  assert.equal(repair(wheelDesign,{gapTolerance:-1}).issues[0].code,'INVALID_OPTION');
});

test('small-model catalog selection, measured pins, focused inspection and stable source pointers', () => {
  const full=capabilities();
  const tiny=capabilities({compact:true});
  assert.ok(JSON.stringify(tiny).length < JSON.stringify(full).length/10);
  assert.deepEqual(tiny.components.map((c)=>c.id),full.components.map((c)=>c.id));
  const detail=capabilities({compact:true,family:'vehicles',shapes:['box','lathe'],components:['wheel']});
  assert.equal(detail.families.length,1);
  assert.equal(detail.families[0].examples.length,2);
  assert.equal(detail.components.length,1);
  const wheel=detail.components[0];
  assert.ok(wheel.pinBounds.find((pin)=>pin.pin==='hub').center[2]>0);
  assert.ok(detail.parameters.lathe && !detail.parameters.extrude);
  for (const [options,code] of [[{family:'bad'},'UNKNOWN_FAMILY'],[{shapes:['bad']},'UNKNOWN_SHAPE'],
    [{components:['bad']},'UNKNOWN_COMPONENT'],[{template:'bad'},'UNKNOWN_TEMPLATE'],[null,'INVALID_OPTION']])
    assert.equal(capabilities(options).issues[0].code,code);
  const narrow=inspect(wheelDesign,{compact:true,parts:['tire']});
  assert.equal(narrow.layout,undefined);
  assert.equal(narrow.issueCount,1);
  assert.deepEqual(narrow.focus[0].part,wheelDesign.parts[1]);
  assert.equal(narrow.focus[0].path,'/parts/1');
  assert.equal(narrow.issues[0].patch.path,'/parts/1/at');
  assert.equal(inspect(wheelDesign,{parts:['unknown']}).issues[0].code,'UNKNOWN_PART');
  assert.equal(inspect(wheelDesign,{limit:0}).issues[0].code,'INVALID_OPTION');
});

test('portable short notation expands to an ordinary recipe and remains a closed data grammar', () => {
  const sub=capabilities({compact:true,workshop:true});
  assert.equal(sub.workshop.examples.length,2);
  for (const sample of sub.workshop.examples) {
    const out=compile(sample);
    assert.ok(out.ok,JSON.stringify(out.issues));
    assert.deepEqual(compile(out.design),out);
    assert.equal(out.design.program,undefined);
    assert.deepEqual(inspect(sample).issues,[]);
  }
  assert.equal(compile({name:'x',parts:[],program:'part=box(1,2,3)'}).ok,false);
  for (const program of ['p=box(1,2,3)\nimport("x")','p=box(1,2,3) | at(Math.random(),0,1)',
    'p=box(1,2,3) | print(sign,https://example.invalid)','f=load(file:///bad.obj)']) {
    const bad=compile({program});
    assert.equal(bad.ok,false);
    assert.equal(bad.issues[0].code,'INVALID_PROGRAM');
    assert.ok(bad.issues[0].path.startsWith('/program'));
  }
  assert.equal(compile({program:'x'.repeat(16001)}).issues[0].code,'INPUT_LIMIT');
});
