import test from 'node:test';
import assert from 'node:assert/strict';
import { inflateSync } from 'node:zlib';
import { capabilities, compile, renderCatalog } from '../object-api.js';

test('compact model queries only include examples of the requested shapes, all of which compile',()=>{
  const all=capabilities();
  assert.equal(all.shapes.length,21);
  assert.ok(all.shapes.includes('stroke'));
  assert.deepEqual(Object.keys(all.shapeExamples),all.shapes);
  for (const id of all.shapes) {
    const design=all.shapeExamples[id];
    assert.ok(design.parts.some((p)=>p.shape===id));
    const built=compile(design);
    assert.ok(built.ok && built.pieceCount && built.triangles,id+' '+JSON.stringify(built.issues));
  }
  assert.equal(capabilities({compact:true}).shapeExamples,undefined);
  const two=capabilities({compact:true,shapes:['lathe','box']});
  assert.deepEqual(Object.keys(two.shapeExamples),['box','lathe']);
  assert.deepEqual(two.shapeExamples.lathe,all.shapeExamples.lathe);
});

test('the numbered visual catalog is a deterministic PNG of real, separately addressable items',()=>{
  const query={shapes:['extrude','box'],components:['wheel','dialGauge'],templates:['radio']};
  const sheet=renderCatalog(query);
  assert.ok(sheet.ok,JSON.stringify(sheet.issues));
  assert.deepEqual(sheet,renderCatalog(query));
  assert.deepEqual(sheet.items.map((row)=>row.id),['extrude','box','wheel','dialGauge','radio']);
  assert.deepEqual(sheet.items.map((row)=>row.number),[1,2,3,4,5]);
  assert.equal(sheet.items[2].kind,'component');
  const bytes=Buffer.from(sheet.data,'base64');
  assert.equal(bytes.readUInt32BE(0),0x89504e47);
  assert.equal(bytes.readUInt32BE(16),sheet.width);
  assert.equal(bytes.readUInt32BE(20),sheet.height);
  const rgb=inflateSync(bytes.subarray(41,41+bytes.readUInt32BE(33)));
  for (const {bounds:[x,y,u,v]} of sheet.items) {
    assert.ok(x>=0 && y>=0 && u<sheet.width && v<sheet.height);
    let shown=0;
    for (let j=y+5;j<v-30;j++) for(let i=x+5;i<u-5;i++) {
      const k=j*(sheet.width*3+1)+1+3*i;
      if (rgb[k]!==0x1b || rgb[k+1]!==0x27 || rgb[k+2]!==0x34) shown++;
    }
    assert.ok(shown>300,'each cell must contain a mesh');
  }
  assert.notEqual(renderCatalog({...query,view:'profile'}).data,sheet.data);
  const next=renderCatalog({components:['wheel','gear'],start:21});
  assert.deepEqual(next.items.map(i=>i.number),[21,22]);
});

test('the visual catalog accepts only bounded lists of known IDs and fixed cameras',()=>{
  const cases=[
    [{components:['missing']},'UNKNOWN_COMPONENT'],
    [{shapes:['file:///invalid']},'UNKNOWN_SHAPE'],
    [{templates:['https://example.invalid']},'UNKNOWN_TEMPLATE'],
    [{shapes:['tube'],view:'bad'},'INVALID_OPTION'],
    [{components:['wheel','wheel']},'INVALID_OPTION'],
    [{shapes:['box','cylinder'],start:99},'INVALID_OPTION'],
    [{shapes:['box'],view:null},'INVALID_OPTION'],
    [{components:capabilities().components.map((c)=>c.id)},'INVALID_OPTION'],
    [{},'INVALID_OPTION'],
  ];
  for (const [options,code] of cases) assert.equal(renderCatalog(options).issues[0].code,code);
});
