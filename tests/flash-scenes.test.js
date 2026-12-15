import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter, once } from 'node:events';
import { PassThrough } from 'node:stream';
import { createFlashScenes } from '../server/agent/flash-scenes.js';
import { beginActionGroup, clearHistory, pushAction, undo, redo, getHistoryStatus } from '../src/modules/shared/undo.js';

const request = { sessionId: 'original', generationId: 'operation-123', mode: 'new', prompt: 'Un observatorio en la montaña.' };
function harness() {
  const events = [], sent = [];
  const session = { socket: new EventEmitter() };
  const registry = {
    sessions: new Map([[request.sessionId, session]]),
    select(id) { return this.sessions.get(id); },
    async routeCommand(...args) {
      sent.push(args);
      return { ok: true, data: { name: 'Isla' } };
    },
  };
  const child = Object.assign(new EventEmitter(), {
    stdout: new PassThrough(), stderr: new PassThrough(),
    kill() { this.killed = true; this.emit('close', null); },
  });
  const scene = createFlashScenes(registry, options => { child.emit('spawned', options); return child; });
  const abort = new AbortController();
  const start = (data = request) => scene.generate(data, 'http://127.0.0.1:1234', abort.signal, e => events.push(e));
  const launched = once(child, 'spawned').then(([options])=>options);
  return { scene, child, abort, start, launched, events, sent, session };
}

test('Flash binds MCP calls to one tab and operation, then expires its ticket', async () => {
  const {scene, child, start, launched, events, sent, session} = harness();
  const done = start();
  const {token, prompt} = await launched;
  assert.ok(prompt.includes(request.prompt));
  assert.equal(scene.resolve('unknown'), undefined);
  await assert.rejects(start(), {code:'SCENE_BUSY'});
  const command = scene.resolve(token);
  await command('preview_object', {});
  await command('commit_object', {id: 3});
  assert.deepEqual(sent[1], ['commit_object', {id: 3}, 'original', 'operation-123']);
  child.stdout.write(JSON.stringify({type:'text', part:{text:'Hecho ' + token}}) + '\n');
  child.emit('close', 0);
  await done;
  assert.deepEqual(events.map(e => e.type), ['started','step','completed']);
  assert.equal(events.at(-1).created, 1);
  assert.ok(!('usage' in events.at(-1)));
  assert.ok(!JSON.stringify(events).includes(token));
  assert.equal(scene.resolve(token), undefined);
  await assert.rejects(command('commit_object',{}),{code:'FLASH_CANCELLED'});
  assert.equal(session.socket.listenerCount('close'), 0);
});

test('PSX keeps the brief intact and reports cumulative provider tokens and MCP calls once', async () => {
  const {scene, child, start, launched, events} = harness();
  const brief = '  Una calle de noche.\nLluvia y neones.  ';
  const done = start({ ...request, mode: 'psx', prompt: brief });
  const {token, prompt, url} = await launched;
  assert.equal(new URL(url).searchParams.get('profile'), 'psx');
  assert.ok(prompt.endsWith(brief));
  assert.match(prompt, /una vez a compose_psx.*una frase/);
  const command = scene.resolve(token, 'psx');
  await command('commit_object', {id: 1});
  await command('commit_object', {id: 2});
  const send = (type, part) => child.stdout.write(JSON.stringify({type, part}) + '\n');
  const tool = {tool: 'retrovisor_compose_psx', callID: 'a', state: {status: 'completed', input: {token}}};
  send('tool_use', {...tool, state: {status: 'running'}});
  send('tool_use', tool);
  send('tool_use', {...tool, id: 'replay'});
  send('tool_use', {tool: 'other', callID: 'b'});
  const first = {id: 'step1', tokens: {input: 11, output: 5, cache: {read: 17, write: 2}, reasoning: 3, total: 35}};
  send('step_finish', first);
  send('step_finish', first);
  send('tool_use', {tool: 'retrovisor_review', id: 'b', state: {status: 'error', error: token}});
  send('step_finish', {id: 'step2', tokens: {input: 12, output: 4, cache: {read: 3}}});
  child.emit('close', 0);
  await done;
  const totals = {input: 23, output: 9, cacheRead: 20, cacheWrite: 2, reasoning: 3, total: 54, tools: 2};
  assert.deepEqual(events.filter(e => e.type === 'usage').map(e => e.usage), [
    {input: 11, output: 5, cacheRead: 17, cacheWrite: 2, reasoning: 3, total: 35, tools: 1},
    totals,
  ]);
  assert.deepEqual(events.at(-1).usage, totals);
  assert.equal(events.at(-1).created, 2);
  assert.ok(!JSON.stringify(events).includes(token));
});

test('Flash ignores malformed usage, bounds sums and omits usage when the CLI reports no tokens', async () => {
  for (const withTokens of [false, true]) {
    const {scene, child, start, launched, events} = harness();
    const done = start();
    const {token} = await launched;
    await scene.resolve(token)('commit_object', {});
    child.stdout.write('null\ninvalid\n{"type":"step_finish"}\n{"type":"tool_use","part":{"tool":"retrovisor_commit"}}\n');
    const step = (tokens, id) => child.stdout.write(JSON.stringify({type: 'step_finish', part: {tokens, id}}) + '\n');
    step({input: '123', output: -5, total: null, reasoning: 1.5, cache: {write: 1e99}}, 'step');
    if (withTokens) {
      step({input: Number.MAX_SAFE_INTEGER, output: -2}, 'step');
      step({input: 57, cache: {write: 3}, total: '60'});
      step({total: 70});
    }
    child.emit('close', 0);
    await done;
    assert.equal(events.filter(e => e.type === 'usage').length, withTokens ? 3 : 0);
    if (withTokens) {
      assert.deepEqual(events.at(-1).usage, {input: Number.MAX_SAFE_INTEGER, total: Number.MAX_SAFE_INTEGER,
        output: 0, reasoning: 0, cacheRead: 0, cacheWrite: 3, tools: 1});
    } else assert.ok(!('usage' in events.at(-1)));
  }
});

test('abort and disconnection shut down Flash and reject stale tool calls', async () => {
  for (const reason of ['abort','disconnect','shutdown']) {
    const {scene, child, start, launched, session, abort} = harness();
    const done = start();
    const {token} = await launched;
    const command = scene.resolve(token);
    if (reason === 'abort') abort.abort();
    if (reason === 'disconnect') session.socket.emit('close');
    if (reason === 'shutdown') scene.close();
    await assert.rejects(done, {code:'FLASH_CANCELLED'});
    assert.ok(child.killed);
    assert.equal(scene.resolve(token), undefined);
    await assert.rejects(command('commit_object',{}),{code:'FLASH_CANCELLED'});
  }
});

test('retro profiles isolate a single accepted command and provide a replay plan to that editor',async()=>{
  for (const [mode,command,args] of [
    ['actor','design_actor',{face:'smile',outfit:'leather'}],
    ['set','compose_set',{items:[{kind:'bench',x:0,z:0}]}],
  ]){
    const {scene,child,start,launched,events}=harness();
    const done=start({...request,mode});
    const {url,token,prompt}=await launched;
    assert.ok(prompt.endsWith(request.prompt));
    assert.equal(new URL(url).searchParams.get('profile'),mode);
    assert.equal(scene.resolve(token,'scene'),undefined);
    const route=scene.resolve(token,mode);
    await assert.rejects(route('add_terrain',{}),{code:'FLASH_LIMIT'});
    await route(command,args);
    await assert.rejects(route(command,args),{code:'FLASH_LIMIT'});
    child.emit('close',0);
    await done;
    assert.deepEqual(events.at(-1).retroPlan,{command,args});
    assert.equal(events.at(-1).created,1);
    assert.equal(scene.resolve(token,mode),undefined);
  }
});

test('Flash refuses missing target, empty brief and no-op completion', async () => {
  const {start, child, launched} = harness();
  for (const invalid of [{prompt:'  '}, {mode:'reset'}, {generationId:''}, {sessionId:''}, {prompt:'x'.repeat(4001)}])
    await assert.rejects(start({...request, ...invalid}), {code:'INVALID_SCENE_REQUEST'});
  const done = start();
  await launched;
  child.emit('close', 0);
  await assert.rejects(done, {code:'FLASH_NO_CHANGES'});
});

test('one Flash operation can exceed normal history depth and cancel without discarding redo', () => {
  clearHistory();
  let n = 0;
  const add = () => { n++; pushAction({type:'one', undo(){ n--; }, redo(){ n++; }}); };
  add();
  undo();
  const cancel = beginActionGroup('cancel');
  assert.equal(redo(), null);
  add();
  cancel(false);
  assert.equal(n,0);
  assert.equal(redo(),'one');
  const finish = beginActionGroup('Flash');
  assert.equal(undo(),null);
  for (let i=0; i<65; i++) add();
  finish(true);
  assert.equal(n,66);
  assert.equal(getHistoryStatus().undoDepth,2);
  assert.equal(undo(),'Flash');
  assert.equal(n,1);
  assert.equal(redo(),'Flash');
  assert.equal(n,66);
  clearHistory();
});

test('Flash stops an invalid set after five independent rejected submissions', async () => {
  for(const recover of [false,true]){
    const {scene,child,start,launched,sent,events}=harness();
    const done=start({...request,mode:'set'});
    const {token}=await launched;
    const rejected=i=>child.stdout.write(JSON.stringify({
      type:'tool_use',part:{callID:String(i),tool:'retrovisor_compose_set',state:{status:'error'}},
    })+'\n');
    for(let i=1;i<=4;i++)rejected(i);
    rejected(4);
    await new Promise(resolve=>setImmediate(resolve));
    assert.ok(!child.killed);
    assert.equal(sent.length,0);
    if(recover){
      const args={items:[{kind:'bench',x:0,z:0}]};
      await scene.resolve(token,'set')('compose_set',args);
      rejected(5); // late event cannot discard the already accepted scene
      child.emit('close',0);
      await done;
      assert.deepEqual(events.at(-1).retroPlan.args,args);
      assert.equal(sent.length,1);
    }else{
      const failure=assert.rejects(done,{code:'FLASH_LIMIT'});
      rejected(5);
      await failure;
      assert.ok(child.killed);
      assert.equal(sent.length,0);
    }
    assert.equal(scene.resolve(token,'set'),undefined);
  }
});

test('Flash reports an exhausted response with no edit and preserves the partial usage', async () => {
  const {start, child, launched, events, sent} = harness();
  const done = start({...request, mode:'set'});
  await launched;
  child.stdout.write(JSON.stringify({type:'step_finish',
    part:{id:'s',reason:'length',tokens:{total:315,input:15,output:0,reasoning:300}}})+'\n');
  child.emit('close', 0);
  await assert.rejects(done, {code:'FLASH_RESPONSE_LIMIT'});
  assert.equal(sent.length,0);
  assert.ok(events.some(e=>e.type==='usage'&&e.usage.total===315));
  assert.ok(!events.some(e=>e.type==='completed'));
});
