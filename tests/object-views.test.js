import test from 'node:test';
import assert from 'node:assert/strict';
import { inflateSync } from 'node:zlib';
import { compile, decorate, renderViews, repair, revise, sampleMotion } from '../object-api.js';
import { bandDesign, wheelDesign, printDesign } from './fixtures/object-bridge.js';

function png(data) {
  const b = Buffer.from(data, 'base64');
  assert.equal(b.toString('hex', 0, 8), '89504e470d0a1a0a');
  const width = b.readUInt32BE(16), height = b.readUInt32BE(20);
  assert.equal(b.toString('ascii', 37, 41), 'IDAT');
  const raw = inflateSync(b.subarray(41, 41 + b.readUInt32BE(33)));
  assert.equal(raw.length, height * (width*3 + 1));
  return { raw, width, height };
}

test('CPU views are deterministic PNGs with pixel-accurate part labels and no canvas', () => {
  const design = repair(bandDesign).design;
  const settings = { width: 256, height: 224, mask: true };
  const pass = renderViews(design, settings);
  assert.ok(pass.ok);
  assert.deepEqual(renderViews(design, settings), pass);
  assert.deepEqual(pass.views.map((v) => v.id), ['front','profile','three-quarter']);
  for (const view of pass.views) {
    const photo = png(view.data);
    const { raw, width, height } = png(view.mask);
    assert.deepEqual([width,height], [256,224]);
    const counts = Array(view.visibility.length+1).fill(0);
    for (let y=0;y<height;y++) {
      const row = y*(width*3+1);
      assert.equal(raw[row],0);
      for (let x=0;x<width;x++) {
        const offset = row + 3*x + 1;
        counts[raw[offset]]++;
        assert.equal(raw[offset],raw[offset+1]);
      }
    }
    assert.ok(counts[0] > width*height*0.2 && counts[0] < width*height*0.9);
    assert.equal(photo.width,width);
    for (const v of view.visibility) assert.equal(v.pixels, counts[v.id]);
    assert.ok(view.visibility.find((v) => v.piece === 'stripe').pixels > 100);
  }
});

test('motion affects offline snapshots and unsafe view options return errors', () => {
  const input = {template:'windmill'};
  const a = renderViews(input, {views:['front'],width:192});
  const b = renderViews(input, {views:['front'],width:192,time:0.31});
  assert.notEqual(a.views[0].data,b.views[0].data);
  for (const options of [{views:['constructor']},{views:[]},{width:4096},{mask:1},{background:'url(file:)'}]) {
    const response = renderViews(input, options);
    assert.equal(response.ok,false);
    assert.equal(response.issues[0].code,'INVALID_OPTION');
  }
});

test('animation samples only contain driven mesh matrices and can be requested out of order', () => {
  const design = repair(wheelDesign).design;
  const samples = sampleMotion(design,{times:[0.5,0,2,0.5]});
  assert.equal(samples.duration,2);
  assert.deepEqual(samples.pieces,['tire__tire','tire__rim','tire__hub']);
  const [moved,rest,looped,again] = samples.frames;
  assert.deepEqual(moved,again);
  assert.deepEqual(rest.matrices,looped.matrices);
  const scene = compile(design);
  const source = scene.pieces.find((item)=>item.id===samples.pieces[0]).transform.matrix;
  rest.matrices[0].forEach((value,i)=>assert.ok(Math.abs(value-source[i])<1e-6));
  assert.notDeepEqual(rest.matrices,moved.matrices);
  const fixed=sampleMotion(bandDesign,{times:[0]});
  assert.deepEqual(fixed.frames,[{time:0,matrices:[]}]);
  for (const options of [null,{times:[]},{times:[-1]},{times:[61]},{times:Array(257).fill(0)},{times:[1],other:true}])
    assert.equal(sampleMotion(design,options).issues[0].code,'INVALID_OPTION');
});

test('a hinge follows the back edge of an inclined panel and leaves its support stationary', () => {
  const design={name:'Canopy',parts:[
    {name:'wall',shape:'box',size:[3,2,.2]},
    {name:'shade',shape:'box',size:[3,.1,1.2],rotation:[-18,0,0],at:[0,.9,.6],color:'accent'},
  ],motion:{target:'shade',kind:'hinge',axis:'x',pivotFace:'back',amount:-65,seconds:2}};
  const result=compile(design);
  const m=sampleMotion(design,{times:[0,1]});
  assert.deepEqual(m.pieces,['shade']);
  const point=(matrix,z)=>[0,1,2].map((i)=>matrix[12+i]+matrix[8+i]*z);
  const tip=m.frames.map((f)=>point(f.matrices[0],.6));
  assert.ok(Math.abs(tip[0][1]-tip[1][1])>.5);
  for (const frame of m.frames)
    point(frame.matrices[0],-.6).forEach((value,i)=>assert.ok(Math.abs(value-result.joints[0].pivot[i])<1e-6));
  assert.equal(compile({...design,motion:{...design.motion,kind:'lift'}}).ok,false);
});

test('lettering and custom pixels agree with CPU visibility, are deterministic, and add no geometry', () => {
  const full=compile(printDesign);
  assert.equal(full.triangles,48);
  assert.deepEqual(full,compile(JSON.parse(JSON.stringify(printDesign))));
  assert.ok(full.materials.every((m)=>m.texture.origin==='bottom-left' && m.texture.palette.length===16));
  const flat={...printDesign,parts:printDesign.parts.map(({print,...row})=>row)};
  const options={views:['front','back'],width:224,mask:true};
  const ink=renderViews(printDesign,options).views;
  const unpainted=renderViews(flat,options).views;
  assert.equal(ink[0].mask,unpainted[0].mask);
  assert.notEqual(ink[0].data,unpainted[0].data);
  assert.equal(ink[1].data,unpainted[1].data);
  const piece={name:'tile',shape:'box',size:[1,1,.1],repeat:{count:3,step:[1,0,0]}};
  const design=(print)=>({name:'tiles',parts:[{...piece,print}]});
  const pixels=compile(design({pattern:'pixels',rows:['00ff','02aa'],colors:['#000','#fff']}));
  assert.equal(pixels.materials.length,1);
  assert.deepEqual(pixels.materials[0].texture.rows.slice(2),['02aa','00ff']);
  for (const print of [{pattern:'sign',text:'<svg>'},{pattern:'sign',text:'https://test.invalid/'},
    {pattern:'sign'}, {pattern:'pixels',rows:['00','000']},{pattern:'pixels',rows:['ab','x9']},
    {pattern:'pane',url:'file:///x.png'}]) assert.equal(compile(design(print)).ok,false);
});

test('focus follows a named mesh or a whole component and isolation preserves the mask IDs', () => {
  const shape=repair(wheelDesign).design;
  const settings={views:['profile'],mask:true,width:240};
  const get=(options)=>renderViews(shape,{...settings,...options}).views[0];
  const whole=get({}), zoom=get({focus:['tire__hub'],isolate:true});
  const hub=(view)=>view.visibility.find((v)=>v.piece==='tire__hub');
  assert.equal(hub(zoom).id,hub(whole).id);
  assert.ok(hub(zoom).pixels>10*hub(whole).pixels);
  assert.ok(zoom.visibility.filter((v)=>v.pixels).every((v)=>v.piece==='tire__hub'));
  const tire=get({focus:['tire'],isolate:true});
  assert.equal(tire.visibility.filter((v)=>v.pixels).length,3);
  assert.equal(renderViews(shape,{focus:['bad']}).issues[0].code,'UNKNOWN_PART');
  assert.equal(renderViews(shape,{isolate:true}).issues[0].code,'INVALID_OPTION');
});

test('local finishing changes only unprinted surfaces, with stable IDs, pivots, colors and bounds', ()=>{
  const input={name:'Shop',program:[
    'rack=box(3,2,.4) | print(boards)',
    'cards=box(.3,.4,.06) | front(rack) | grid(6,3,xy,.34,.45) | colors(#ad3049,#2786af,trim)',
    'window=box(.05,1,1) | right(rack) | hinge(3s,y,edge_back,40)',
  ].join('\n')};
  const initial=compile(input);
  const local=decorate(input);
  assert.ok(local.ok);
  assert.deepEqual(local.changes.map((c)=>c.piece),['cards','window']);
  const decorated=compile(local.design);
  assert.deepEqual(initial.bounds,decorated.bounds);
  assert.deepEqual(initial.joints,decorated.joints);
  assert.deepEqual(initial.design.parts[0],local.design.parts[0]);
  assert.equal(decorated.triangles,initial.triangles);
  assert.deepEqual(initial.pieces.map((p)=>[p.id,p.color]),decorated.pieces.map((p)=>[p.id,p.color]));
  assert.deepEqual(decorate(local.design).changes,[]);
  assert.deepEqual(decorate(input,{parts:['window']}).changes.map((c)=>c.piece),['window']);
  assert.equal(decorate(input,{seed:-1}).issues[0].code,'INVALID_OPTION');
});

test('normalized pixel picks identify the same geometry as the mask and provide a mount, without returning PNGs',()=>{
  const input={name:'TV',parts:[
    {name:'body',shape:'box',size:[4,2,1],at:[5,0.2,-4],repeat:{count:2,step:[6,0,0]}},
  ]};
  const query={views:['front'],picks:[[.8,.47],[0,0],[1,1]],width:320,height:180};
  const rendered=renderViews(input,{...query,mask:true}),view=rendered.views[0];
  const mask=png(view.mask), hit=view.picks[0];
  const [x,y]=hit.pixel;
  assert.equal(mask.raw[y*(1+mask.width*3)+1+x*3],hit.id);
  assert.equal(hit.part,'body');
  assert.equal(hit.path,'/parts/0');
  assert.equal(hit.piece,'body_2');
  assert.equal(hit.copy,2);
  assert.deepEqual(hit.normal,[0,0,1]);
  assert.equal(hit.mount.attach.copy,2);
  assert.equal(hit.mount.attach.surface,true);
  assert.equal(hit.mount.attach.face,'front');
  assert.ok(Math.abs(hit.local[2]-.5)<1e-6);
  assert.equal(view.picks[1].piece,null);
  assert.deepEqual(view.picks[2],{pixel:[319,179],id:0,piece:null});
  const compact=renderViews(input,{...query,image:false}).views[0];
  assert.deepEqual(compact.picks,view.picks);
  assert.deepEqual(compact.visibility,view.visibility);
  assert.equal(compact.data,undefined);
  assert.equal(compact.mimeType,undefined);
  assert.equal(compact.mask,undefined);
  const updated=revise(input,[
    {op:'add',path:'/origin',value:rendered.origin},
    {op:'add',path:'/parts/-',value:{name:'badge',shape:'box',size:[.2,.1,.03],...hit.mount}},
  ]);
  assert.ok(updated.ok,JSON.stringify(updated.issues));
  const bounds=compile(updated.design).pieces.at(-1).bounds;
  for (const [i,v] of [bounds.center[0],bounds.center[1],bounds.min[2]].entries())
    assert.ok(Math.abs(v-hit.point[i])<1e-6);
});

test('picking an isolated hub resolves its pin and avoids proposing a static attachment to a moving target',()=>{
  const options={views:['profile'],picks:[[.5,.5]],width:129,focus:['tire__hub'],isolate:true,mask:true,image:false};
  const moving=renderViews(wheelDesign,options).views[0];
  assert.equal(moving.picks[0].piece,'tire__hub');
  assert.equal(moving.picks[0].mount,undefined);
  assert.equal(png(moving.mask).width,129);
  const stationary=structuredClone(wheelDesign);
  delete stationary.motion;
  const hit=renderViews(stationary,options).views[0].picks[0];
  assert.deepEqual(hit.mount.attach,{to:'tire',face:'right',pin:'hub',surface:true});
  assert.equal(hit.mount.at[0],0);
  const added=compile({...stationary,origin:compile(stationary).origin,parts:[...stationary.parts,{name:'cap',shape:'box',size:[.03,.15,.15],...hit.mount}]});
  assert.ok(added.ok,JSON.stringify(added.issues));
  assert.ok(Math.abs(added.layout.at(-1).center[0]-added.origin[0]-(hit.point[0]+.015))<1e-5);
  for (const overrides of [{image:0},{picks:'url'},{picks:Array(17).fill([0,0])},{picks:[[2,1]]},{picks:[null]}])
    assert.equal(renderViews(stationary,{...options,...overrides}).issues[0].code,'INVALID_OPTION');
});
