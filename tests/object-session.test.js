import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join, relative } from 'node:path';
import { capabilities, compile, createObjectSession, edit, exportGLB, inspect, renderCatalog, renderViews, styles } from '../object-api.js';
import { printDesign, wheelDesign } from './fixtures/object-bridge.js';

function directory(t) {
  const folder = mkdtempSync(join(tmpdir(), 'retrovisor tests '));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  return folder;
}

const valid = (result) => {
  assert.ok(result.ok, JSON.stringify(result.issues));
  return result;
};
const bench = {
  name: 'Bench',
  modules: [{ name: 'control', parts: [
    { name: 'face', shape: 'box', size: [1,.5,.1], print: { pattern: 'sign', text: 'OLD' } },
  ] }],
  parts: [
    { name: 'body', shape: 'box', size: [3,2,1], at: [3,2,1] },
    { name: 'badge', use: 'control', attach: { to: 'body', face: 'front' } },
    { name: 'dial', use: 'dialGauge', attach: { to: 'body', face: 'left', self: 'back' } },
  ],
  motion: { kind: 'spin', target: 'dial', axis: 'x', seconds: 2 },
};

test('named edits, workshop instructions and nested patches keep the author frame and original attachments', () => {
  const before = valid(compile(bench));
  const source = structuredClone(bench);
  const out = valid(edit(bench, [
    { part: 'dial', move: [-1,0,0] },
    { part: 'badge', set: { attach: { align: [1,1] } } },
    { module: 'control', part: 'face', set: { print: { text: 'NEW' } } },
    { add: { name: 'mark', use: 'crown', attach: { to: 'body', face: 'top' } } },
    { motion: { seconds: 3 } }, { palette: { trim: '#661177' } },
  ]));
  assert.deepEqual(bench, source);
  assert.deepEqual(out.design.origin, before.origin);
  assert.deepEqual(out.design.motion, { ...bench.motion, seconds: 3 });
  assert.deepEqual(out.design.parts[2].attach, bench.parts[2].attach);
  assert.deepEqual(out.design.parts[1].attach, { ...bench.parts[1].attach, align: [1,1] });
  assert.deepEqual(out.design.modules[0].parts[0].print, { pattern: 'sign', text: 'NEW' });
  assert.deepEqual(valid(compile(out.design)).pieces[0], before.pieces[0]);
  const removed = valid(edit(out.design, [{ part: 'mark', remove: true }, { motion: null }]));
  assert.equal(removed.design.parts.length, 3);
  assert.equal(removed.design.motion, undefined);
  const changed = valid(edit(removed.design, 'style(aether)\ndial | move(.5,0,0) | style(works)\nbody | paint(#302020)'));
  assert.equal(changed.design.style, 'aether');
  assert.equal(changed.design.parts[0].color, '#302020');
  assert.equal(changed.design.parts[2].style, 'works');
  assert.deepEqual(changed.design.parts[2].at, [-.5,0,0]);
  assert.deepEqual(changed.origin, before.origin);
  assert.ok(exportGLB(JSON.parse(JSON.stringify(changed.design))).ok);
});

test('edits are atomic with useful errors, no inherited fields, scripts or getter execution', () => {
  const baseline = structuredClone(bench);
  const getter = { get set() { throw Error('do not read'); } };
  for (const [bad, code] of [
    [{ part:'missing', move:[0,0,1] },'UNKNOWN_PART'],
    [{ module:'unknown', part:'face', move:[1,0,0] },'UNKNOWN_MODULE'],
    [{ part:'body', set:{ name:'other' } },'INVALID_EDIT'],
    [{ part:'body', set:{ color: 'accent' }, move:[1,0,0] },'INVALID_EDIT'],
    [{ part:'body', set:{ size:[-1,2,3] } },'OUT_OF_RANGE'],
    [{ part:'body', set:{ uri:'file:///bad' } },'UNKNOWN_FIELD'],
    [{ style:'bogus' },'UNKNOWN_STYLE'],
    [JSON.parse('{"part":"body","set":{"__proto__":{"bad":1}}}'),'INVALID_DATA'],
    [getter,'INVALID_DATA'],
  ]) {
    const out = edit(bench,[{ part:'body', move:[1,0,0] }, bad]);
    assert.equal(out.ok,false);
    assert.equal(out.design,undefined);
    assert.equal(out.issues[0].code,code,JSON.stringify(out.issues));
  }
  assert.equal(edit(bench,'import("node:fs")').issues[0].code,'INVALID_PROGRAM');
  assert.equal(edit(bench,{part:'body',remove:true}).ok,false);
  assert.equal({}.bad, undefined);
  assert.deepEqual(bench, baseline);
});

test('palette families share the model grammar, allow editable source and leave older local modules in charge', () => {
  const index = styles(), ids = Object.values(index.styles).flat();
  assert.equal(new Set(ids).size,16);
  assert.ok(JSON.stringify(index).length < 320);
  assert.deepEqual(capabilities({ compact:true }).styles, Object.keys(index.styles));
  for (const [style, members] of Object.entries(index.styles)) {
    const family = valid(styles({ style })).styles[style];
    const sheet = valid(renderCatalog({ style }));
    assert.deepEqual(sheet.items.map((row) => row.id), members);
    for (const use of members) {
      const row = { name:'sample', use };
      const design = { name:use, style, parts:[row] };
      const built = valid(compile(design));
      assert.equal(built.issues.length, 0, use);
      assert.ok(built.triangles <= 500 && built.pieceCount <= 20);
      assert.ok(built.pieces.every((p)=>Object.values(family.palette).includes(p.color)), use);
      const expanded = valid(styles({ component:use })).module;
      const custom = valid(compile({ ...design, modules:[expanded], parts:[{ ...row, use:expanded.name }] }));
      assert.deepEqual(custom.pieces, built.pieces, use);
      assert.ok(valid(exportGLB(design)).glb.length);
      const local = valid(compile({ ...design, modules:[{ name:use, parts:bench.modules[0].parts }] }));
      assert.equal(local.pieceCount,1);
      const other = valid(edit(design,{ part:'sample', style:style==='works'?'arcade':'works' }));
      assert.deepEqual(other.bounds,built.bounds);
      assert.notDeepEqual(compile(other.design).materials,built.materials);
    }
  }
  assert.equal(styles({style:'missing'}).issues[0].code,'UNKNOWN_STYLE');
  assert.equal(styles({component:'missing'}).issues[0].code,'UNKNOWN_COMPONENT');
  assert.equal(styles({component:'constructor'}).ok,false);
  const first = styles({ component:'fanlight' });
  first.module.parts.length = 0;
  assert.ok(styles({ component:'fanlight' }).module.parts.length);
  assert.equal(inspect({ name:'one', style:'deco', parts:[{ name:'motif', use:'lotus' }] }).ok,true);
});

test('session replies contain only status, bounded errors, statistics and paths, with no shared history', (t) => {
  const outputDir = directory(t);
  const session = createObjectSession({ outputDir, summary:true, keep:true });
  const call = (op, args = {}) => {
    const result = session.request({ version:1, op, ...args });
    assert.deepEqual(Object.keys(result).sort(), ['files','format','issues','ok','operation','stats','version']);
    assert.ok(JSON.stringify(result).length < 1100);
    return result;
  };
  const full = compile(printDesign);
  const report = valid(call('compile',{design:printDesign}));
  assert.equal(report.stats.pieces,full.pieceCount);
  assert.ok(JSON.stringify(report).length * 20 < JSON.stringify(full).length);
  assert.ok(valid(call('edit',{edits:'banner | paint(#336699)'})));
  const bad = call('edit',{edits:[{part:'banner',move:[.5,0,0]},{part:'bad',remove:true}]});
  assert.equal(bad.ok,false);
  assert.equal(bad.issues[0].code,'UNKNOWN_PART');
  assert.deepEqual(bad.files,{});
  const data = valid(call('saveDesign')).files;
  const recipe = JSON.parse(readFileSync(data.design));
  assert.equal(recipe.parts[0].color,'#336699');
  assert.equal(recipe.parts[0].at,undefined);
  const glb = valid(call('exportGLB')).files.glb;
  assert.deepEqual(readFileSync(glb),exportGLB(recipe).glb);
  assert.notEqual(glb,valid(call('exportGLB')).files.glb);
  const files = valid(call('renderViews',{options:{views:['front'],mask:true,width:80}})).files;
  assert.equal(Object.keys(files).length,2);
  assert.ok(files.front && files['front-mask']);
  const catalog = valid(call('renderCatalog',{options:{style:'works'}})).files;
  for (const file of [...Object.values(files),catalog.catalog]) {
    assert.ok(!relative(outputDir,file).startsWith('..') && isAbsolute(file));
    assert.equal(readFileSync(file).readUInt32BE(),0x89504e47);
  }
  const motion = valid(call('sampleMotion',{options:{times:[0,1]}}));
  assert.equal(JSON.parse(readFileSync(motion.files.motion)).frames.length,2);
  const other = createObjectSession({ outputDir });
  assert.equal(other.request({version:1,op:'exportGLB'}).ok,false);
});

test('the bridge only writes under a host-granted root, ignores no invalid export options, and accepts compact edits', (t) => {
  const dir = directory(t);
  const run = (messages, enabled = true) => execFileSync(process.execPath,[
    'scripts/object-bridge.mjs', ...(enabled ? ['--output-dir',dir] : []),
  ],{ encoding:'utf8', input:messages.map((m)=>JSON.stringify({ version:1, summary:true, ...m })).join('\n') })
    .trim().split('\n').map((line)=>JSON.parse(line));
  const begin = { op:'compile', design:wheelDesign, keep:true };
  assert.equal(run([begin,{op:'exportGLB'}],false)[1].issues[0].code,'OUTPUT_DISABLED');
  assert.deepEqual(readdirSync(dir),[]);
  const [first, fixed, bad, path, extra, file] = run([begin,
    {op:'edit',edits:{part:'tire',move:[-.03,0,0]},keep:true},
    {op:'edit',edits:{part:'tire',move:[1000,0,0]},keep:true},
    {op:'exportGLB',options:{path:'../bad.glb'}},
    {op:'exportGLB',outputDir:'file:///danger'},
    {op:'exportGLB'},
  ]);
  assert.equal(first.stats.warnings,1);
  assert.equal(fixed.stats.warnings,0);
  assert.equal(bad.ok,false);
  assert.equal(path.issues[0].code,'INVALID_OPTION');
  assert.equal(extra.issues[0].code,'INVALID_REQUEST');
  assert.equal(readdirSync(dir).length,1);
  assert.equal(file.stats.warnings,0);
  assert.deepEqual(readFileSync(file.files.glb), exportGLB(edit(wheelDesign,{part:'tire',move:[-.03,0,0]}).design).glb);
});

test('relative scale uses native local size once per instance, preserving mounts, copies and printable labels', () => {
  const original = { ...wheelDesign, parts:wheelDesign.parts.map((p)=>p.name==='tire'
    ? {...p, repeat:{count:2,step:[0,0,1.3]}} : p) };
  const expected = capabilities({components:['wheel']}).components[0].size;
  const recipe = valid(edit(original, {part:'tire',scale:1.15})).design;
  assert.deepEqual(recipe.parts[1].size,expected.map(n=>n*1.15));
  assert.deepEqual(recipe.parts[1].attach,original.parts[1].attach);
  assert.deepEqual(recipe.parts[1].repeat,original.parts[1].repeat);
  assert.deepEqual(valid(edit(original,'tire | scale(1.15)')).design,recipe);
  assert.deepEqual(valid(edit(bench,'badge | scale(1,2,1)')).design.parts[1].size,[1,1,.1]);
  for(const value of [0,-1,'1.2',[1,0,2],[1,1]])
    assert.equal(edit(original,{part:'tire',scale:value}).issues[0].code,'INVALID_EDIT');
  for(const command of ['plaque','label','sign']) {
    const program='board=box(2,.6,.1) | print('+command+',DESTINO,#eeddaa)';
    assert.deepEqual(valid(compile({program})).design.parts[0].print,
      {pattern:'sign',text:'DESTINO',ink:'#eeddaa'});
  }
});

test('swap reuses an existing mounted root and motion, discards old surface data and keeps the session valid',()=>{
  const first={program:[
    'style(deco)',
    'wall=bevel(2,2,.75)',
    'dial=box(.85,.85,.2) | front(wall,.3,.2) | print(panel) | spin(6s,z)',
    'pointer=box(.08,.38,.03) | front(dial) | paint(trim)',
  ].join('\n')};
  const source=compile(first);
  const a=edit(first,{part:'dial',swap:'porthole'});
  const b=edit(first,'dial | swap(porthole)');
  assert.ok(a.ok && b.ok);
  assert.deepEqual(a.design,b.design);
  assert.equal(a.design.parts[1].use,'porthole');
  assert.equal(a.design.parts[1].print,undefined);
  assert.equal(a.design.parts[1].shape,undefined);
  assert.deepEqual(a.design.parts[1].attach,source.design.parts[1].attach);
  assert.deepEqual(a.design.motion,source.design.motion);
  assert.deepEqual(a.design.parts[2],source.design.parts[2]);
  assert.ok(compile(a.design).joints[0].pieces.length>5);
  assert.deepEqual(a.design.parts[1].size,[.85,.85,.2]);
  const fit=edit(first,'dial | swap(gear,.8,.8,.12) | style(works)');
  assert.deepEqual(fit.design.parts[1].size,[.8,.8,.12]);
  assert.equal(fit.design.parts[1].style,'works');
  const native={program:'gem=crystal() | mirror(x) | at(.75,0,0)'};
  const changed=edit(native,{part:'gem',swap:'box'});
  assert.equal(changed.design.parts[0].mirror,'x');
  assert.equal(changed.design.parts[0].shape,'box');
  assert.ok(changed.design.parts[0].size.every(x=>x>0));
  const {request}=createObjectSession({keep:true});
  assert.ok(request({version:1,op:'compile',design:first}).ok);
  for(const swap of ['constructor','___','https://invalid.local/x','lathe',{use:'gear'}])
    assert.equal(request({version:1,op:'edit',edits:{part:'dial',swap}}).ok,false);
  assert.deepEqual(request({version:1,op:'compile'}).design,source.design);
});

test('one export can edit, save and render one consistent model, retaining only successful exports', (t) => {
  const outputDir = directory(t);
  const { request } = createObjectSession({ outputDir, summary:true, keep:true });
  const send = (args = {}) => request({ version:1, op:'exportGLB', ...args });
  const design = { program: [
    'style(works)',
    'wall=bevel(3,1.8,.4)',
    'dial=box(.7,.7,.18) | front(wall) | spin(8s,z)',
  ].join('\n') };
  const include = ['design','views'];
  const first = valid(send({ design }));
  assert.deepEqual(Object.keys(first.files),['glb']);
  assert.deepEqual(readFileSync(first.files.glb), valid(exportGLB(design)).glb);
  const edits = 'dial | swap(porthole) | style(deco)';
  const updated = valid(send({ edits, include }));
  assert.deepEqual(Object.keys(updated.files), ['glb','design','front','profile','three-quarter']);
  assert.equal(new Set(Object.values(updated.files).map((path)=>dirname(path))).size, 1);
  assert.equal(updated.stats.joints, 1);
  assert.equal(updated.stats.views, 3);
  assert.equal(updated.operation, 'exportGLB');
  assert.equal(updated.design, undefined);
  assert.equal(updated.glb, undefined);
  const recipe = valid(edit(design, edits)).design;
  assert.deepEqual(JSON.parse(readFileSync(updated.files.design)), recipe);
  const glb = valid(exportGLB(recipe)).glb;
  assert.deepEqual(readFileSync(updated.files.glb), glb);
  for (const { id, data } of valid(renderViews(recipe)).views)
    assert.deepEqual(readFileSync(updated.files[id]), Buffer.from(data, 'base64'));
  for (const bad of [
    { edits: [{part:'dial',move:[.1,0,0]}, {part:'absent',remove:true}], include },
    { edits: 'dial | move(.1,0,0)', options:{url:'x'}, include },
    { include: ['design','design'] }, { include:['../bad'] }, { include: 'views' },
    { include: [] }, { op:'edit', include, edits }, { op:'saveDesign', edits },
  ]) {
    const reply = send(bad);
    assert.equal(reply.operation, bad.op ?? 'exportGLB');
    assert.equal(reply.ok,false);
    assert.deepEqual(reply.files,{});
  }
  assert.equal(readdirSync(outputDir).length,2);
  assert.deepEqual(readFileSync(valid(send()).files.glb),glb);
  const temp = valid(send({keep:false,edits:{motion:{seconds:4}},include:['design']}));
  assert.equal(JSON.parse(readFileSync(temp.files.design)).motion.seconds,4);
  assert.deepEqual(readFileSync(valid(send()).files.glb),glb);
  let ran = false;
  const unsafe = Object.defineProperty([],0,{enumerable:true,get(){ ran=true; return 'views'; }});
  assert.equal(send({include:unsafe}).ok,false);
  assert.equal(ran,false);
});
