import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile,mkdtemp,mkdir,writeFile,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { editorChallenges,suite } from '../src/modules/agent/benchmark.js';
import { drawingVersion,drawingChallenges as cases } from '../src/modules/agent/drawing-benchmark.js';
import { directInstructions } from '../src/modules/agent/deepseek-plan.js';
import { assignment,digest } from '../scripts/benchmark/request.mjs';
import { checkComparison,loadSeries,inspectResponse } from '../scripts/benchmark/series.mjs';
import { drawingReview } from '../scripts/benchmark/diagnostics.js';

test('RV-02 has twelve shared prompts and three matched changes. Only the prompt and drawing guide go to a model',async()=>{
  assert.equal(cases.length,12);
  assert.deepEqual(suite('a',false,drawingVersion),suite('b',false,drawingVersion));
  assert.throws(()=>suite('a',false,'rv-03'));
  assert.equal(new Set(editorChallenges.map(c=>c.id)).size,editorChallenges.length);
  assert.equal(cases.filter(c=>c.pair).length,3);
  for(const p of ['object','actor','set'])assert.equal(cases.filter(c=>c.profile===p).length,4);
  const docs=await readFile(new URL('../docs/benchmark/rv-02.md',import.meta.url),'utf8');
  const csv=(await readFile(new URL('../docs/benchmark/rv-02.csv',import.meta.url),'utf8')).trim().split(/\r?\n/);
  assert.equal(csv.length,cases.length+1);
  for(const [index,item] of cases.entries()) {
    assert.equal(item.criteria.length,3);
    assert.ok(item.free&&item.technique==='paint');
    assert.ok(docs.includes('> '+item.brief)&&docs.includes('&reto='+item.id+')'));
    const row=csv[index+1].slice(1,-1).split('","');
    assert.equal(row.length,csv[0].split('","').length);
    assert.equal(row[1],item.id);
    assert.deepEqual(row.slice(6,10),[item.brief,...item.criteria]);
    if(item.pair) {
      const first=cases.find(c=>c.id===item.pair);
      assert.equal(first.profile,item.profile);
      assert.equal(first.art,item.art);
      assert.notEqual(first.brief,item.brief);
      assert.ok(item.criteria.some((c,i)=>c!==first.criteria[i]));
      assert.equal(assignment(first).payload.messages[0].content,assignment(item).payload.messages[0].content);
    }
    for(const maxTokens of [1024,2048,4096,8192,16384,32768]) {
      const {payload}=assignment(item,'low',undefined,maxTokens);
      const content=directInstructions(item.profile,false,item.brief,undefined,{art:item.art,free:true,technique:'paint',maxTokens});
      assert.deepEqual(payload.messages,[{role:'system',content},{role:'user',content:item.brief}]);
      assert.equal(payload.max_tokens,maxTokens);
      for(const check of item.criteria)assert.ok(!content.includes(check));
    }
  }
  assert.notEqual(assignment(cases[0],'low',undefined,2048).payload.messages[0].content,assignment(cases[0]).payload.messages[0].content);
});

test('drawing manifests require matching prompts, limits and editions, and cannot use catalog programs',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'rv-02-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  async function make(name,side,items,guide='draw-paint',maxTokens=2048) {
    const folder=join(dir,name,side);
    await mkdir(folder,{recursive:true});
    const requests=items.map(item=>({id:item.id,...assignment(item,'low',guide,maxTokens)}));
    await writeFile(join(folder,'requests.json'),JSON.stringify({
      version:drawingVersion,model:'fixture-'+side,side,guide,effort:'low',maxTokens,requests,
    }));
    for(const {id,hash}of requests) {
      const content=JSON.stringify({name:'Test',draw:['shape #BB3322 box 0,10,0 20,20,20']});
      await writeFile(join(folder,id+'.json'),JSON.stringify({
        id,hash,stamp:'2026-12-19T10:00:00Z',ms:14,finish:'stop',content,contentHash:digest(content),
      }));
    }
    return loadSeries(name,side,dir);
  }
  const short=cases.slice(0,3);
  const left=await make('one','a',short);
  const right=await make('two','b',short);
  assert.equal(left.version,drawingVersion);
  assert.doesNotThrow(()=>checkComparison([left,right]));
  const partial=await make('incomplete','b',short.slice(0,2));
  assert.throws(()=>checkComparison([left,partial]),/mismos retos/);
  const other=await make('long','b',short,'draw-paint',8192);
  assert.throws(()=>checkComparison([left,other]),/max-output/);
  assert.throws(()=>checkComparison([left,{...right,version:'rv-01'}]),/edición/);
  await assert.rejects(make('catalog','b',short,'current'),/Manifiesto/);
  for(const {item,result}of left.rows){
    assert.ok(item.free);
    assert.equal(inspectResponse(item,result).attempt.ok,true);
    const bad=inspectResponse(item,{content:JSON.stringify({program:'boxA=box(1,1,1)'})});
    assert.equal(bad.attempt.ok,false);
    assert.equal(bad.suggestion,undefined);
  }
});

test('only rated, built drawings count for the visual checks. Both directions must pass a change',()=>{
  const rows=cases.map(item=>({item,ok:true,edits:[]}));
  const report=rate=>drawingReview(rows,rate);
  assert.deepEqual(report(()=>null).changes.map(c=>c.status),['unrated','unrated','unrated']);
  assert.deepEqual(report(()=>'yes').changes.map(c=>c.status),['passed','passed','passed']);
  rows[0].edits.push('ajuste');
  rows[1].ok=false;
  const mixed=report((item,i)=>item.id==='ballena'&&i===1?'no':item.id==='anden'?null:'yes');
  assert.deepEqual(mixed.changes.map(c=>c.status),['failed','unbuilt','unrated']);
  assert.deepEqual(mixed.profiles[0],{profile:'object',built:4,attempts:4,unedited:3,yes:11,no:1,unrated:0});
  assert.equal(mixed.profiles[1].built,3);
  assert.equal(mixed.profiles[1].yes,9);
  assert.equal(mixed.profiles[2].unrated,3);
  assert.deepEqual(drawingReview(rows.slice(-3),()=>'yes').changes,[]);
});
