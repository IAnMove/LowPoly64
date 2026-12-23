import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { clickKeyControl } from './helpers/retro-direct.js';
import { limitSoftwareRendering } from './helpers/scene-rendering.js';

const endpoint='https://api.deepseek.com/chat/completions';
const fake='sk-retrovisor-fictitious-test-only';
const otherKey='test-only.compatible+model_key';
const nanURL='https://api.nan.builders/v1/chat/completions';
const permitted=[endpoint,nanURL,'https://models.example.org/team/v1/chat/completions','http://127.0.0.1:11434/v1/chat/completions'];
const headers={'Access-Control-Allow-Origin':'null'};
const fixture=JSON.parse(readFileSync(new URL('../../src/data/psx/flash-views.json',import.meta.url)))['flash-atocha'];
const count=page=>page.evaluate(()=>window.__LOWPOLY64_STATE__.userObjects.children.length);
const success = (value,reason='stop')=>({
  status:200,headers,
  json:{
    choices:[{finish_reason:reason,message:{content:JSON.stringify(value),reasoning_content:fake}}],
    usage:{prompt_tokens:120,completion_tokens:220,prompt_cache_hit_tokens:10,
      completion_tokens_details:{reasoning_tokens:32},extra:fake},
  },
});

async function open(page) {
  test.setTimeout(200000);
  await limitSoftwareRendering(page);
  const editorOrigin=new URL(test.info().project.use.baseURL).origin;
  const errors=[],leaks=[],requests=[],probes=[],replies=[];
  // Block every non-local address. No outbound traffic or credentials are
  // needed even if a future regression changes the URL.
  await page.route('**/*',async route=>{
    const req=route.request(), url=new URL(req.url());
    if (url.port==='47831' || url.pathname.startsWith('/agent/')) probes.push(url.pathname);
    if (permitted.includes(req.url()) && req.method()==='POST') {
      requests.push(req);
      const next=replies.shift();
      if (!next) return route.abort();
      return typeof next==='function' ? next(route) : route.fulfill(next);
    }
    if (req.method()==='POST'||[fake,otherKey].some(k=>JSON.stringify([req.headers(),req.url(),req.postData()]).includes(k))) {
      leaks.push(url.pathname);
      return route.abort();
    }
    if (url.origin!==editorOrigin) return route.abort();
    return route.continue();
  });
  page.on('websocket',ws=>{if (/47831|\/agent\//.test(ws.url())) probes.push('websocket');});
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',e=>{ if([fake,otherKey].some(k=>e.text().includes(k))) leaks.push('console'); });
  await page.goto('/?studio=ai&provider=deepseek&endpoint=https%3A%2F%2Fignored.invalid&model=wrong',{waitUntil:'domcontentloaded',timeout:120000});
  await page.waitForFunction(()=>window.__LOWPOLY64_READY__,null,{timeout:90000});
  const fieldPage=page.frameLocator('.ai-key-slot iframe');
  const key=fieldPage.locator('#key'), send=fieldPage.locator('#send');
  const state=page.locator('.ai-progress'), brief=page.locator('#ai-brief');
  await expect(key).toBeVisible({timeout:30000});
  const submit=async reply=>{
    replies.push(reply);
    await key.fill(fake);
    await expect(send).toBeEnabled();
    await clickKeyControl(page,send);
    await expect(key).toHaveValue('');
  };
  const clean=async()=>{
    expect(probes).toEqual([]);
    expect(leaks).toEqual([]);
    expect(errors).toEqual([]);
    expect(await page.evaluate(tokens=>[
      document.documentElement.outerHTML,JSON.stringify(localStorage),JSON.stringify(sessionStorage),
      location.href,document.cookie,...Array.from(document.querySelectorAll('textarea,input'),el=>el.value),
    ].some(value=>tokens.some(token=>value.includes(token))),[fake,otherKey])).toBe(false);
  };
  return {key,send,state,brief,replies,requests,submit,clean};
}

test('one user click sends just the brief to Flash from an opaque frame and creates one undoable scene',async({page})=>{
  await page.context().addCookies([{name:'never-send',value:'cookie',url:endpoint,sameSite:'None',secure:true}]);
  const {key,send,state,brief,requests,replies,clean}=await open(page);
  const prompt='Una estación de cristal con palmeras y un colibrí de cobre.';
  await expect(page.locator('.ai-modes')).toBeHidden();
  await expect(page.locator('.ai-generate')).toBeHidden();
  expect(await page.locator('iframe[title*="DeepSeek"]').evaluate(frame=>frame.contentDocument)).toBeNull();
  expect(await key.evaluate(()=>self.origin)).toBe('null');
  await expect(key).toHaveAttribute('type','password');
  await expect(key).toHaveAttribute('autocomplete','off');
  expect(await count(page)).toBe(0);
  await brief.fill(fake);
  await expect(brief).toHaveValue('');
  await brief.fill(prompt);
  await page.frameLocator('.ai-key-slot iframe').locator('#remember').uncheck();
  await key.fill('contraseña');
  await clickKeyControl(page,send);
  await expect(key).toHaveAttribute('aria-invalid','true');
  await key.fill(fake);
  await expect(send).toBeEnabled();
  await send.evaluate(button=>button.click());
  await expect(key).toHaveValue(fake);
  await clean();
  expect(requests.length).toBe(0);
  replies.push(success(fixture.plan.args));
  await clickKeyControl(page,send);
  await expect(state).toHaveAttribute('data-state','done',{timeout:60000});
  expect(requests).toHaveLength(1);
  const request=requests[0], body=request.postDataJSON();
  expect(request.headers().authorization).toBe('Bearer '+fake);
  expect(request.headers().referer).toBeUndefined();
  expect(request.headers().cookie).toBeUndefined();
  expect(request.headers().origin).toBe('null');
  expect(body).toEqual({model:'deepseek-flash',response_format:{type:'json_object'},
    max_tokens:8192,reasoning_effort:'low',stream:false,
    messages:[{role:'system',content:expect.stringContaining('JSON')},{role:'user',content:prompt}]});
  expect(request.postData()).not.toContain(fake);
  expect(request.postData()).not.toContain(fixture.prompt);
  await expect(key).toHaveValue('');
  await expect(send).toBeDisabled();
  await expect(page.locator('.ai-usage summary')).toContainText('340 tokens');
  await expect(page.locator('.ai-plan')).toBeVisible();
  await page.locator('.ai-another').click();
  await expect(brief).toBeFocused();
  await expect(brief).toHaveValue(prompt);
  expect(await count(page)).toBeGreaterThan(5);
  await page.locator('#scene-undo').click();
  await expect.poll(()=>count(page)).toBe(0);
  await page.locator('#scene-redo').click();
  await expect.poll(()=>count(page)).toBeGreaterThan(5);
  await key.fill(fake);
  await page.locator('.ai-return').click();
  await expect(page.locator('iframe[title*="DeepSeek"]')).toBeHidden();
  await page.locator('#workspace-ai-tab').click();
  await expect(key).toHaveValue('');
  expect(requests).toHaveLength(1);
  await clean();
});

test('provider failures, unsafe replies and cancellation never consume another request or replace the open scene',async({page})=>{
  const {key,send,state,brief,requests,submit,clean}=await open(page);
  await page.locator('[data-profile=actor]').click();
  await brief.fill('Una piloto retro con bufanda.');
  await expect(send).toHaveText('Crear personaje');
  await submit(success({face:'freckles',outfit:'work',gear:['scarf']}));
  await expect(state).toHaveAttribute('data-state','done',{timeout:45000});
  const ids = ()=>page.evaluate(()=>window.__LOWPOLY64_STATE__.userObjects.children.map(child=>child.uuid));
  const before=await ids();
  expect(before.length).toBeGreaterThan(0);
  const responses=[
    [ {status:401,headers,json:{error:{message:fake}}}, 'rechazó la clave' ],
    [ {status:402,headers,body:fake}, 'saldo' ],
    [ {status:429,headers,body:fake}, 'límite' ],
    [ {status:307,headers:{...headers,location:'https://example.org/stolen'}}, 'directamente' ],
    [ success({name:fake,face:'young',outfit:'knit'}), 'JSON' ],
    [ success({},'length'), 'agotó' ],
    [ {status:200,headers,body:'X'.repeat(262145)}, 'JSON' ],
    [ success({command:'undo',args:{}}), 'no coincide' ],
  ];
  for (const [reply,hint] of responses) {
    const n=requests.length;
    await submit(reply);
    await expect(state).toHaveAttribute('data-state','error');
    await expect(page.locator('.ai-outcome')).toContainText(hint);
    await expect(key).toHaveValue('');
    expect(requests.length).toBe(n+1);
    expect(await ids()).toEqual(before);
    await clean();
  }
  let release;
  const aborting = new Promise(resolve=>{release=resolve;});
  await submit(async route=>{await aborting; await route.abort().catch(()=>{});});
  await expect(state).toHaveAttribute('data-state','running');
  await expect.poll(()=>requests.length).toBe(2+responses.length);
  await page.locator('.ai-stop').click();
  release();
  await expect(page.locator('.ai-outcome')).toContainText('detenida');
  expect(await ids()).toEqual(before);
  await clean();
});

test('phone layout supports an editable object, local copy/paste and GLB without providing any key',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  const {key,send,state,brief,requests,clean}=await open(page);
  await expect(page.locator('.ai-key-slot iframe')).toBeInViewport({ratio:.99});
  await expect(page.locator('.ai-direct-cost')).toBeInViewport({ratio:.99});
  const localPicker=page.locator('[data-realm-trial]');
  const choices=()=>localPicker.locator('option').evaluateAll(options=>options.map(o=>o.value));
  expect(await choices()).toEqual(expect.arrayContaining(['stall','harbor','shrine']));
  await expect(page.locator('[data-try-art]')).toBeHidden();
  expect(await page.locator('#ai-endpoint').evaluate(field=>field.scrollWidth<=field.clientWidth)).toBe(true);
  await page.locator('[data-profile=object]').click();
  expect(await choices()).toEqual(expect.arrayContaining(['radio','lamp','camera','camper','lucerna']));
  await brief.fill('Un portillo de metal');
  await expect(send).toHaveText('Crear objeto');
  await expect(send).toBeDisabled();
  await expect(key).toHaveValue('');
  await expect(page.locator('.ai-key-slot')).toBeInViewport();
  await key.fill(fake);
  await page.locator('[data-profile=actor]').click();
  expect(await choices()).toEqual(expect.arrayContaining(['frog','mouse','fox','explorer','queen']));
  await expect(key).toHaveValue('');
  await page.locator('[data-profile=object]').click();
  await key.fill(fake);
  const manual=page.locator('.ai-paste summary');
  await manual.evaluate(node=>node.scrollIntoView({block:'center'}));
  // The key box is an opaque frame. Ensure hit testing has returned
  // to the outer document after scrolling the compact phone panel.
  await expect(manual).toBeInViewport({ratio:.99});
  await manual.hover();
  await manual.click({delay:80});
  await expect(page.locator('.ai-paste')).toHaveAttribute('open','');
  await expect(key).toHaveValue('');
  await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:undefined}));
  await page.locator('[data-copy-brief]').click();
  const copy=page.locator('[data-copy-source]');
  await expect(copy).toBeVisible();
  expect(await copy.inputValue()).toContain('Un portillo de metal');
  expect(await copy.inputValue()).toContain('style(id)');
  const json=page.locator('#ai-paste-json'), build=page.locator('[data-apply-json]');
  await json.fill(fake);
  await expect(json).toHaveValue('');
  await expect(build).toBeDisabled();
  await json.fill('bad json');
  await build.click();
  await expect(state).toHaveAttribute('data-state','error');
  expect(await count(page)).toBe(0);
  const reply={name:'Portillo',program:'style(works)\nhull=bevel(2,1.3,.85)\nwindow=porthole(.83,.83,.2) | front(hull,-.68,0) | spin(5s,z)'};
  await json.fill('```json\n'+JSON.stringify(reply)+'\n```');
  await build.click();
  await expect(state).toHaveAttribute('data-state','done',{timeout:30000});
  await expect(page.locator('.ai-current')).toContainText('Plano local');
  await expect(page.locator('.ai-usage')).toBeHidden();
  await expect(page.locator('.ai-object-plan')).toBeVisible();
  const download=page.waitForEvent('download',{timeout:30000});
  await page.locator('.ai-object-plan [data-object-glb]').click();
  const bytes=readFileSync(await (await download).path());
  expect(bytes.toString('utf8',0,4)).toBe('glTF');
  expect(bytes.includes(fake)).toBe(false);
  expect(requests).toHaveLength(0);
  await clean();
});

test('a different provider discards the old credential and only the selected destination receives a POST',async({page})=>{
  const {key,send,state,brief,requests,replies,clean}=await open(page);
  const api=page.locator('#ai-endpoint'), name=page.locator('#ai-model');
  const fieldPage=page.frameLocator('.ai-key-slot iframe');
  const address='https://models.example.org/team/v1/chat/completions';
  await expect(api).toHaveValue(endpoint);
  await expect(name).toHaveValue('deepseek-flash');
  await page.locator('[data-profile=actor]').click();
  await brief.fill('Una violinista al amanecer');
  await key.fill(fake);
  await name.fill('deepseek-v4-pro');
  await expect(key).toHaveValue('');
  await expect(send).toBeEnabled();
  await key.fill(fake);
  await api.fill('https://models.example.org/team/v1/');
  await name.fill('organization/Model-4:free');
  await name.blur();
  await expect(api).toHaveValue(address);
  await expect(key).toHaveValue('');
  await expect(send).toBeDisabled();
  await expect(fieldPage.locator('label[for=key]')).toContainText('models.example.org');
  await expect(page.locator('[data-api-keys]')).toBeHidden();
  await expect(page.locator('[data-api-cost]')).toBeHidden();
  const csp=await fieldPage.locator('meta[http-equiv]').getAttribute('content');
  expect(csp).toContain('connect-src '+address+';');
  expect(csp).not.toContain('api.deepseek.com');
  expect(requests).toHaveLength(0);
  replies.push(success({face:'freckles',outfit:'tunic'}));
  await key.fill(otherKey);
  await key.press('Enter');
  await expect(state).toHaveAttribute('data-state','done',{timeout:45000});
  expect(requests).toHaveLength(1);
  const request=requests[0];
  expect(request.url()).toBe(address);
  expect(request.headers().authorization).toBe('Bearer '+otherKey);
  expect(request.headers().referer).toBeUndefined();
  expect(request.headers().cookie).toBeUndefined();
  expect(request.postDataJSON()).toEqual({model:'organization/Model-4:free',max_tokens:8192,stream:false,
    messages:[{role:'system',content:expect.stringContaining('JSON')},{role:'user',content:'Una violinista al amanecer'}]});
  expect(request.postData()).not.toContain(fake);
  expect(request.postData()).not.toContain(otherKey);
  await expect(key).toHaveValue('');
  await expect(page.locator('.ai-current')).toContainText('organization/Model-4:free');
  await expect(page.locator('.ai-usage summary')).toContainText('models.example.org');
  await key.fill(otherKey);
  await page.locator('[data-reset-api]').click();
  await expect(api).toHaveValue(endpoint);
  await expect(name).toHaveValue('deepseek-flash');
  await expect(key).toHaveValue('');
  await expect(fieldPage.locator('label[for=key]')).toContainText('api.deepseek.com');
  await expect(page.locator('[data-api-keys]')).toBeVisible();
  expect(requests).toHaveLength(1);
  await clean();
});

test('unsafe destinations never mount a password field and a local model can run without Authorization',async({page})=>{
  const {key,send,brief,requests,replies,state,clean}=await open(page);
  const api=page.locator('#ai-endpoint'), name=page.locator('#ai-model');
  await page.locator('[data-profile=actor]').click();
  await brief.fill('Una viajera');
  await key.fill(fake);
  for (const address of ['http://remote.test/v1','https://user:test@provider.test/v1','https://provider.test/v1?x=y',new URL(page.url()).origin]) {
    await api.fill(address);
    await expect(api).toHaveAttribute('aria-invalid','true');
    await expect(page.locator('.ai-key-slot iframe')).toHaveCount(0);
  }
  await api.fill(fake);
  await expect(api).toHaveValue('');
  await api.fill('http://127.0.0.1:11434/v1');
  await name.fill(fake);
  await expect(name).toHaveValue('');
  await expect(page.locator('.ai-key-slot iframe')).toBeHidden();
  await name.fill('qwen3:4b');
  await name.blur();
  await expect(key).toHaveValue('');
  await expect(send).toBeEnabled();
  expect(requests).toHaveLength(0);
  const reply=success({face:'young',outfit:'knit',era:'PS2'});
  const answer=reply.json.choices[0].message;
  answer.content='```json\n'+answer.content+'\n```';
  replies.push(reply);
  await clickKeyControl(page,send);
  await expect(state).toHaveAttribute('data-state','done',{timeout:45000});
  expect(requests).toHaveLength(1);
  expect(requests[0].url()).toBe('http://127.0.0.1:11434/v1/chat/completions');
  expect(requests[0].headers().authorization).toBeUndefined();
  expect(requests[0].postDataJSON().model).toBe('qwen3:4b');
  await expect(page.locator('.ai-current')).toContainText('qwen3:4b');
  await clean();
});

test('NaN Flash keeps one tab key across modes and distinguishes exhausted reasoning from a cut-off plan',async({page})=>{
  const {key,send,state,brief,requests,replies,clean}=await open(page);
  const api=page.locator('#ai-endpoint'), name=page.locator('#ai-model');
  const box=page.frameLocator('.ai-key-slot iframe');
  await key.fill(fake);
  await page.locator('[data-nan-api]').click();
  await expect(api).toHaveValue(nanURL);
  await expect(name).toHaveValue('deepseek-v4-flash');
  await expect(page.locator('#ai-reasoning')).toHaveValue('none');
  await expect(key).toHaveValue('');
  await expect(send).toBeDisabled();
  await expect(box.locator('#remember')).toBeChecked();
  await expect(box.locator('meta[http-equiv]')).toHaveAttribute('content',/connect-src https:\/\/api\.nan\.builders\/v1\/chat\/completions;/);
  await key.fill(otherKey);
  for (const profile of ['actor','object','set']) {
    await page.locator('[data-profile='+profile+']').click();
    await expect(send).toBeEnabled();
    await expect(key).toHaveAttribute('placeholder',/Clave lista/);
    await expect(key).toHaveValue('');
    await expect(name).toHaveValue('deepseek-v4-flash');
  }
  await brief.fill('Invernadero de cristal al atardecer.');
  const ranOut=success({},'length');
  ranOut.json.choices[0].message.content='';
  ranOut.json.usage={prompt_tokens:1841,completion_tokens:8192,completion_tokens_details:{reasoning_tokens:8192}};
  replies.push(ranOut);
  await page.locator('#ai-reasoning').selectOption('high');
  await expect(page.locator('#ai-output')).toHaveValue('8192');
  await expect(page.locator('.ai-reasoning-note')).toBeVisible();
  await clickKeyControl(page,send);
  await expect(state).toHaveAttribute('data-state','error');
  await expect(page.locator('.ai-usage summary')).toContainText('10.033');
  await expect(page.locator('.ai-usage p')).toContainText('8.192 de razonamiento · 0 para el plano');
  await expect(page.locator('.ai-outcome')).toContainText('Sin razonamiento');
  await expect(page.locator('.ai-outcome')).not.toContainText('menos elementos');
  await expect(brief).toHaveValue('Invernadero de cristal al atardecer.');
  expect(await count(page)).toBe(0);
  expect(requests).toHaveLength(1);
  expect(requests[0].postDataJSON().reasoning_effort).toBe('high');
  await page.locator('#ai-reasoning').selectOption('none');
  await expect(send).toBeEnabled();
  await clean();
  replies.push(success(fixture.plan.args));
  await clickKeyControl(page,send);
  await expect(state).toHaveAttribute('data-state','done',{timeout:60000});
  expect(requests).toHaveLength(2);
  const req=requests[1];
  expect(req.url()).toBe(nanURL);
  expect(req.headers().authorization).toBe('Bearer '+otherKey);
  expect(req.headers().origin).toBe('null');
  expect(req.postDataJSON()).toEqual({model:'deepseek-v4-flash',response_format:{type:'json_object'},
    max_tokens:8192,reasoning_effort:'none',stream:false,
    messages:[{role:'system',content:expect.stringContaining('JSON')},{role:'user',content:'Invernadero de cristal al atardecer.'}]});
  expect(await count(page)).toBeGreaterThan(5);
  await page.locator('.ai-return').click();
  await expect(key).toBeHidden();
  await expect(send).toBeDisabled();
  await page.locator('#workspace-ai-tab').click();
  await page.locator('.ai-another').click();
  await page.locator('[data-profile=actor]').click();
  await expect(api).toHaveValue(nanURL);
  await expect(name).toHaveValue('deepseek-v4-flash');
  await expect(send).toBeEnabled();
  await expect(box.locator('#clear')).toBeEnabled();
  await clean();
  await clickKeyControl(page,box.locator('#clear'));
  await expect(send).toBeDisabled();
  await expect(box.locator('#clear')).toBeDisabled();
  await key.fill(otherKey);
  await api.fill('https://models.example.org/team/v1/');
  await api.blur();
  await expect(send).toBeDisabled();
  await expect(key).toHaveValue('');
  await expect(page.locator('#ai-reasoning')).toBeHidden();
  await page.locator('[data-nan-api]').click();
  await expect(send).toBeDisabled();
  expect(requests).toHaveLength(2);
  await clean();
});

test('direct keys survive explicit model changes at the same endpoint, never reload or navigation',async({page})=>{
  const {key,send,state,brief,requests,replies,clean}=await open(page);
  const api=page.locator('#ai-endpoint'), name=page.locator('#ai-model');
  const frame=page.frameLocator('.ai-key-slot iframe');
  await page.locator('[data-profile=actor]').click();
  await brief.fill('Una violinista.');
  await api.fill('https://api.nan.builders/v1');
  await name.fill('deepseek-v4-flash');
  await name.blur();
  await expect(api).toHaveValue(nanURL);
  await expect(page.locator('#ai-reasoning')).toHaveValue('none');
  await key.fill(otherKey);
  await name.fill('some-other-model');
  await name.blur();
  await expect(page.locator('#ai-reasoning')).toBeHidden();
  await expect(send).toBeEnabled();
  replies.push({status:429,headers,body:'limited'});
  await clickKeyControl(page,send);
  await expect(state).toHaveAttribute('data-state','error');
  expect(requests).toHaveLength(1);
  expect(requests[0].postDataJSON().model).toBe('some-other-model');
  expect(requests[0].postDataJSON().reasoning_effort).toBeUndefined();
  expect(requests[0].postDataJSON().response_format).toBeUndefined();
  expect(requests[0].headers().authorization).toBe('Bearer '+otherKey);
  await expect(send).toBeEnabled();
  await page.locator('[data-nan-api]').click();
  await expect(send).toBeEnabled();
  await expect(page.locator('#ai-reasoning')).toHaveValue('none');
  await expect(frame.locator('#key')).toHaveValue('');
  await clean();
  await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true})));
  await expect(page.locator('.ai-key-slot iframe')).toHaveCount(0);
  await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true})));
  await expect(api).toHaveValue(endpoint);
  await expect(send).toBeDisabled();
  await expect(key).toHaveValue('');
  await page.locator('[data-nan-api]').click();
  await key.fill(otherKey);
  await expect(send).toBeEnabled();
  await page.reload({waitUntil:'domcontentloaded'});
  await expect(api).toHaveValue(endpoint,{timeout:60000});
  await expect(name).toHaveValue('deepseek-flash');
  await expect(key).toHaveValue('');
  await expect(frame.locator('#clear')).toBeDisabled();
  await expect(send).toBeDisabled();
  expect(requests).toHaveLength(1);
  await clean();
});

test('Mejorar previews only the viewport, sends exactly the approved JPEG and a compact corrected plan, then restores one step',async({page})=>{
  const {key,send,state,brief,replies,requests,clean}=await open(page);
  await page.locator('[data-profile=object]').click();
  await brief.fill('Descripción privada ajena al plano pegado');
  await page.locator('[data-nan-api]').click();
  await key.fill(otherKey);
  const local={name:'Carcasa',program:[
    'style(arcade)','shell=bevel(2,2.8,.56) | color("1B2140")','rim=band(shell,14%,8%) | paint(#7E6BFF)',
    'lcd=cuboid(1.54,1.16,.1) | front(shell,0,.48) | paint(#D7DDF2)',
  ]};
  await page.locator('.ai-paste summary').click();
  await page.locator('#ai-paste-json').fill(JSON.stringify(local));
  await page.locator('[data-apply-json]').click();
  await expect(state).toHaveAttribute('data-state','done',{timeout:30000});
  const fixed=page.locator('.ai-corrections');
  await expect(fixed).toBeVisible();
  await fixed.locator('summary').click();
  await expect(fixed).toContainText('Línea 3');
  await expect(fixed).toContainText('cuboid');
  const ids=()=>page.evaluate(()=>window.__LOWPOLY64_STATE__.userObjects.children.map(n=>n.uuid));
  const before=await ids();
  const start=page.locator('[data-improve]'), preview=page.locator('[data-preview]');
  await start.click();
  await expect(preview).toBeVisible();
  await expect(page.locator('[data-recipient]')).toContainText('deepseek-v4-flash · api.nan.builders');
  const pin=page.locator('.ai-pin-view'), info=page.locator('#ai-pin-help');
  const marked=async()=>JSON.parse(await page.locator('[data-review-data]').textContent()).point;
  await preview.click();
  await expect(info).toContainText('Pieza');
  expect((await marked()).part).toMatch(/^(lcd|shell)$/);
  await pin.press('ArrowRight');
  expect((await marked()).fromLeftPct).toBeGreaterThan(51);
  await page.locator('[data-clear-point]').click();
  expect(await marked()).toBeUndefined();
  await pin.press('Enter');
  expect((await marked()).fromLeftPct).toEqual(50);
  await expect(send).toHaveText('Enviar imagen y mejorar');
  await page.locator('[data-cancel-review]').click();
  await expect(preview).not.toHaveAttribute('src',/.+/);
  await expect(send).toHaveText('Crear objeto');
  expect(requests).toHaveLength(0);
  await start.click();
  expect(await marked()).toBeUndefined();
  await preview.evaluate(img=>img.decode());
  const rect=await preview.boundingBox();
  await preview.click({position:{x:rect.width*.5,y:rect.height*.34}});
  await expect(info).toContainText('lcd');
  await page.locator('#ai-focus').fill(fake);
  await expect(page.locator('#ai-focus')).toHaveValue('');
  const focus='Haz la pantalla coral y añade una luz';
  await page.locator('#ai-focus').fill(focus);
  const source=await page.locator('[data-review-data]').textContent();
  expect(source).not.toContain('privada');
  expect(source).toContain('rim=band(shell,0.08,0.14)');
  const shot=await preview.getAttribute('src');
  expect(shot.startsWith('data:image/jpeg;base64,/9j/')).toBe(true);
  expect(shot.length).toBeLessThan(524288);
  const photo=await preview.evaluate(async img=>{
    await img.decode();
    const c=document.createElement('canvas'), ctx=c.getContext('2d');
    ctx.drawImage(img,0,0,150,100);
    return [img.naturalWidth,img.naturalHeight,new Set(ctx.getImageData(0,0,150,100).data).size];
  });
  expect(photo[0]).toBeLessThanOrEqual(768);
  expect(photo[1]).toBeLessThanOrEqual(672);
  expect(photo[2]).toBeGreaterThan(20);
  await send.evaluate(button=>button.click());
  expect(requests).toHaveLength(0);
  replies.push(success({edits:['lcd=box(1.54,1.16,.1) | front(shell,0,.48) | paint(#FF7042)',
    'led=sphere(.12) | front(shell,-.5,-.4) | paint(light)']}));
  await clickKeyControl(page,send);
  await expect(page.locator('.ai-current')).toContainText('Revisión visual',{timeout:30000});
  await expect(state).toHaveAttribute('data-state','done');
  expect(requests).toHaveLength(1);
  const req=requests[0], payload=req.postDataJSON();
  expect(req.url()).toBe(nanURL);
  expect(req.headers().authorization).toBe('Bearer '+otherKey);
  expect(req.postData()).not.toContain(otherKey);
  expect(payload.reasoning_effort).toBe('none');
  expect(payload.messages[1].content).toEqual([{type:'text',text:source},{type:'image_url',image_url:{url:shot}}]);
  expect(JSON.parse(source).focus).toBe(focus);
  expect(JSON.parse(source).point.part).toBe('lcd');
  expect(payload.messages[0].content).toContain('Do not remove');
  expect(payload.messages[0].content).toContain('edits');
  expect(await ids()).not.toEqual(before);
  const views=page.locator('.ai-compare-views img');
  await expect(views.first()).toHaveAttribute('src',shot);
  expect(await views.last().getAttribute('src')===shot).toBe(false);
  await expect(page.locator('.ai-object-plan [data-result]')).toContainText('4 piezas');
  await page.locator('[data-revert-review]').click();
  expect(await ids()).toEqual(before);
  await expect(page.locator('.ai-object-plan [data-result]')).toContainText('3 piezas');
  await expect(start).toBeVisible();
  await expect(page.locator('.ai-compare-views')).toBeHidden();
  expect(requests).toHaveLength(1);
  await clean();
});

test('failed visual requests preserve the original and do not retry, attach to normal prompts or expose credentials',async({page})=>{
  const {send,state,brief,replies,requests,submit,clean}=await open(page);
  const prompt='Un jardín con un banco.';
  await brief.fill(prompt);
  await submit(success({items:[{kind:'box',size:[1,1,1],x:0,z:0}]}));
  await expect(state).toHaveAttribute('data-state','done',{timeout:30000});
  const id=()=>page.evaluate(()=>window.__LOWPOLY64_STATE__.userObjects.children[0]?.uuid);
  const original=await id();
  for (const [failure,expected] of [
    [{status:400,headers,json:{error:fake}},'admita imágenes'],
    [success({items:[{kind:'nonsense',x:0,z:1}]}),'corregir el JSON'],
  ]) {
    await page.locator('[data-improve]').click();
    await expect(send).toHaveText('Enviar imagen y mejorar');
    const before=requests.length;
    replies.push(failure);
    await expect(page.locator('label:has([data-keep-parts])')).toBeHidden();
    await expect(page.locator('label:has([data-motion-only])')).toBeHidden();
    await clickKeyControl(page,send);
    await expect(page.locator('.ai-outcome')).toContainText(expected);
    await expect(state).toHaveAttribute('data-state','error');
    expect(requests).toHaveLength(before+1);
    expect(await id()).toBe(original);
    expect(JSON.parse(requests.at(-1).postDataJSON().messages[1].content[0].text).request).toBe(prompt);
    await expect(send).toHaveText('Crear escena');
    await expect(page.locator('[data-preview]')).not.toHaveAttribute('src',/.+/);
  }
  await page.locator('[data-improve]').click();
  await page.locator('[data-profile=object]').click();
  await expect(send).toHaveText('Crear objeto');
  replies.push(success({name:'Cubo',program:'case=box(1)'}));
  await clickKeyControl(page,send);
  await expect(state).toHaveAttribute('data-state','done',{timeout:30000});
  expect(requests).toHaveLength(4);
  expect(requests.at(-1).postDataJSON().messages[1].content).toBe(prompt);
  await clean();
});

test('small screens can build a free character, recover JSON, and decline a visually worse proposal',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  const {key,send,state,brief,replies,requests,clean}=await open(page);
  await page.locator('[data-profile=actor]').click();
  await brief.fill('Un espíritu de porcelana con una sonrisa y ojos turquesas');
  const malformed=success({});
  malformed.json.choices[0].message.content='{"name":"Espectro","program":"mask=ball(1)\neye=spot(mask,.3,.1,.2,.3) | pair() | paint(33F0DD)\nmouth=stroke(mask,.04,-.3,-.25,0,-.4,.3,-.25)",}';
  await key.fill(fake);
  replies.push(malformed);
  await clickKeyControl(page,send);
  await expect(state).toHaveAttribute('data-state','done',{timeout:30000});
  expect(requests).toHaveLength(1);
  expect(requests[0].postDataJSON().messages[0].content).toContain('stroke(parent');
  expect(requests[0].postDataJSON().messages[0].content).not.toContain('outfit=');
  await expect(page.locator('.ai-object-plan > summary')).toContainText('Personaje por piezas');
  await expect(page.locator('.ai-object-plan [data-result]')).toContainText('4 piezas');
  await expect(page.locator('.ai-corrections')).toContainText('saltos de línea, comas finales');
  await expect(page.locator('.ai-corrections')).not.toContainText('decimales');
  const before=await page.evaluate(()=>window.__LOWPOLY64_STATE__.userObjects.children[0].uuid);
  await page.locator('[data-improve]').click();
  await expect(page.locator('[data-preview]')).toBeVisible();
  expect(await page.locator('#ai-workspace').evaluate(s=>s.scrollWidth<=s.clientWidth+1)).toBe(true);
  await expect(send).toHaveText('Enviar imagen y mejorar');
  replies.push(success({edits:['dot=sphere(.05) | at(3,3,3)']}));
  await clickKeyControl(page,send);
  await expect(state).toHaveAttribute('data-state','error',{timeout:20000});
  await expect(page.locator('.ai-outcome')).toContainText('sin apoyo');
  await expect(page.locator('#ai-paste-json')).toHaveValue(/dot=sphere/);
  expect(await page.evaluate(()=>window.__LOWPOLY64_STATE__.userObjects.children[0].uuid)).toBe(before);
  expect(requests).toHaveLength(2);
  await page.locator('[data-improve]').click();
  await expect(send).toHaveText('Enviar imagen y mejorar');
  replies.push(success({edits:['eye | paint(#F1C644)']}));
  await clickKeyControl(page,send);
  await expect(page.locator('.ai-current')).toContainText('Revisión visual',{timeout:20000});
  await expect(page.locator('.ai-object-plan textarea')).toHaveValue(/F1C644/);
  await expect(page.locator('.ai-compare-views')).toBeVisible();
  expect(requests).toHaveLength(3);
  await clean();
});

test('recorded Flash trials run locally, preserve the current tab key and expose the fitted assembly',async({page})=>{
  const {key,send,state,brief,requests,clean}=await open(page);
  await page.locator('[data-profile=object]').click();
  await brief.fill('Conservar mi idea');
  await key.fill(fake);
  await page.locator('[data-try-flash]').click();
  await expect(page.locator('.ai-object-plan [data-result]')).toContainText('Camp Radio 90s',{timeout:30000});
  await expect(brief).toHaveValue('Conservar mi idea');
  await expect(page.locator('.ai-outcome')).toContainText('687 tokens de salida originales');
  await expect(page.locator('.ai-corrections')).toContainText('Centro fijado al extremo');
  await expect(page.locator('.ai-object-plan textarea')).toHaveValue(/tip\(ant,top\)/);
  await expect(send).toBeEnabled();
  await expect(key).toHaveAttribute('placeholder',/Clave lista/);
  expect(requests).toHaveLength(0);
  const target=new URL(page.url());
  target.searchParams.set('trial','owl');
  await page.goto(target.toString(),{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__LOWPOLY64_READY__,null,{timeout:90000});
  await expect(state).toHaveAttribute('data-state','done',{timeout:30000});
  await expect(page.locator('.ai-object-plan [data-result]')).toContainText('Búho Cartero');
  await expect(page.locator('[data-improve]')).toBeVisible();
  const saved=page.locator('[data-replay-review]');
  const before=await page.locator('.ai-object-plan textarea').inputValue();
  const view=()=>page.evaluate(()=>{
    const {camera,orbitControls:orbit,stage}=window.__LOWPOLY64_STATE__;
    return [camera.fov,...camera.position.toArray(),...orbit.target.toArray(),...stage.guides.map(g=>Number(g.visible))].map(n=>+n.toFixed(5));
  });
  const original=await view();
  expect(original[0]).toBe(34);
  expect(original.slice(-3)).toEqual([0,0,0]);
  await saved.click();
  await expect(page.locator('.ai-outcome')).toContainText('101 tokens de salida originales');
  await expect(page.locator('.ai-compare-views')).toBeVisible();
  await expect(saved).toBeHidden();
  await expect(page.locator('.ai-object-plan textarea')).not.toHaveValue(before);
  expect(await view()).toEqual(original);
  await page.locator('[data-compare-review]').click();
  const dialog=page.locator('.ai-compare-dialog');
  await expect(dialog).toBeVisible();
  const slider=dialog.getByRole('slider');
  await expect(slider).toBeFocused();
  await slider.press('End');
  expect(await dialog.evaluate(el=>el.style.getPropertyValue('--reveal'))).toBe('100%');
  await dialog.locator('[data-close-compare]').click();
  await expect(dialog).toBeHidden();
  await expect(dialog.locator('img[src]')).toHaveCount(0);
  await page.locator('[data-revert-review]').click();
  await expect(saved).toBeVisible();
  await expect(page.locator('.ai-object-plan textarea')).toHaveValue(before);
  await expect(send).toBeDisabled();
  await expect(key).toHaveValue('');
  expect(requests).toHaveLength(0);
  await clean();
});

test('ambiguous supports and incomplete replacement dimensions have explicit offline choices, never an automatic retry',async({page})=>{
  const {key,send,state,replies,requests,clean}=await open(page);
  await page.locator('[data-profile=actor]').click();
  const source={name:'Mensajero',program:[
    'body=bevel(1,1,.6) | paint(#F08844)',
    'coat=box(.9,.6,.1) | front(body)',
    'leg=cylinder(.12,.3,.12) | bottom(body)/coat? | pair()',
    'cuff=band(legg,.1,.3) | paint(#122044)',
  ].join('\n')};
  await page.locator('.ai-paste summary').click();
  const json=page.locator('#ai-paste-json'), build=page.locator('[data-apply-json]');
  const choices=page.locator('.ai-support-choices'), program=page.locator('.ai-object-plan textarea');
  await json.fill(JSON.stringify(source));
  await build.click();
  await expect(state).toHaveAttribute('data-state','error');
  await expect(choices).toContainText('leg');
  await expect(choices.locator('button')).toHaveText(['Usar body','Usar coat']);
  expect(await count(page)).toBe(0);
  await json.fill('{}');
  await expect(choices).toBeHidden();
  await json.fill(JSON.stringify(source));
  await build.click();
  await choices.getByRole('button',{name:'Usar body'}).click();
  await expect(choices).toContainText('cuff');
  await expect(choices.locator('button')).toHaveText(['Usar leg']);
  await expect(json).toHaveValue(/bottom\(body\) \| pair/);
  expect(requests).toHaveLength(0);
  await choices.getByRole('button',{name:'Usar leg'}).click();
  await expect(state).toHaveAttribute('data-state','done',{timeout:30000});
  await expect(choices).toBeHidden();
  await expect(program).toHaveValue(/bottom\(body\) \| pair/);
  await expect(page.locator('.ai-object-plan [data-result]')).toContainText('6 piezas');
  expect(requests).toHaveLength(0);
  const original=await program.inputValue();
  await page.locator('[data-improve]').click();
  await expect(send).toHaveText('Enviar imagen y mejorar');
  const keep=page.locator('[data-keep-parts]');
  await expect(keep).toBeChecked();
  await keep.uncheck();
  await key.fill(fake);
  replies.push(success({edits:['leg=cylinder(width,y,z) | bottom(body)','body | paint(#005588)']}));
  await clickKeyControl(page,send);
  await expect(choices).toContainText('Conservar «leg»',{timeout:20000});
  expect(requests[0].postDataJSON().messages[0].content).toContain('Optional "remove"');
  expect(requests).toHaveLength(1);
  await expect(program).toHaveValue(original);
  await choices.getByRole('button').click();
  await expect(state).toHaveAttribute('data-state','done',{timeout:30000});
  await expect(program).toHaveValue(/#005588/);
  await expect(program).toHaveValue(/cylinder\(\.12,\.3,\.12\)/);
  await expect(page.locator('.ai-corrections')).toContainText('se conserva la pieza anterior');
  await expect(page.locator('.ai-compare-views')).toBeVisible();
  await page.locator('[data-revert-review]').click();
  await expect(program).toHaveValue(original);
  expect(requests).toHaveLength(1);
  await clean();
});

test('local joins retarget existing geometry from two choices without sending the image or changing the saved key',async({page})=>{
  const {key,send,state,brief,requests,clean}=await open(page);
  await page.locator('[data-profile=actor]').click();
  await brief.fill('Conservar este encargo');
  await key.fill(fake);
  await page.locator('[data-try-flash]').click();
  await page.locator('[data-replay-review]').click({timeout:30000});
  const program=page.locator('.ai-object-plan textarea'), join=page.locator('[data-join]');
  await expect(program).toHaveValue(/pupilR=/,{timeout:30000});
  const original=await program.inputValue();
  const panel=page.locator('.ai-join-panel'), apply=panel.locator('[data-apply-join]');
  await join.click();
  await expect(panel).toBeVisible();
  await expect(page.locator('.ai-key-slot')).toBeHidden();
  await expect(send).toBeDisabled();
  await expect(apply).toBeDisabled();
  await panel.locator('[data-cancel-join]').click();
  await expect(panel).toBeHidden();
  await expect(send).toBeEnabled();
  await expect(program).toHaveValue(original);
  await join.click();
  const a=panel.getByLabel('Pieza A',{exact:true}),b=panel.getByLabel('Pieza B',{exact:true});
  await a.selectOption('hand');
  await b.selectOption('hand');
  await expect(apply).toBeDisabled();
  await expect(panel.getByRole('alert')).toContainText('distintas');
  await b.selectOption('leaf');
  await panel.getByLabel('Anclaje B',{exact:true}).selectOption('base');
  await panel.locator('[data-join-kind]').selectOption('reuse:stalk');
  await expect(panel.locator('pre')).toContainText('stalk=rod(hand,center,leaf,base,0.07) | paint(#4C7A28)');
  await expect(panel.locator('.pin-a')).toBeVisible();
  await expect(panel.locator('.pin-b')).toBeVisible();
  await page.setViewportSize({width:390,height:844});
  await expect(panel.locator('i')).toBeVisible();
  expect(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  await apply.click();
  await expect(state).toHaveAttribute('data-state','done',{timeout:30000});
  await expect(panel).toBeHidden();
  await expect(program).toHaveValue(/stalk=rod\(hand,center,leaf,base,0\.07\)/);
  await expect(page.locator('.ai-compare-views')).toBeVisible();
  await expect(page.locator('.ai-corrections')).toContainText('Unión local');
  await expect(brief).toHaveValue('Conservar este encargo');
  await expect(key).toHaveAttribute('placeholder',/Clave lista/);
  await page.locator('[data-revert-review]').click();
  await expect(program).toHaveValue(original);
  await expect(brief).toHaveValue('Conservar este encargo');
  await expect(send).toBeEnabled();
  expect(requests).toHaveLength(0);
  await clean();
});

test('mouse example uses a real image pick, recenters a series and frames the taller recorded review offline',async({page})=>{
  const {state,requests,clean}=await open(page);
  await page.locator('[data-profile=actor]').click();
  await page.locator('[data-try-extra]').click();
  const program=page.locator('.ai-object-plan textarea');
  await expect(program).toHaveValue(/around\(stem,10,z\)/,{timeout:30000});
  const first=await program.inputValue();
  const view=()=>page.evaluate(()=>{
    const {camera,orbitControls:orbit}=window.__LOWPOLY64_STATE__;
    return [...camera.position.toArray(),...orbit.target.toArray()].map(n=>+n.toFixed(5));
  });
  const previous=await view();
  await page.locator('[data-join]').click();
  const panel=page.locator('.ai-join-panel'),a=panel.locator('[data-join-part=A]');
  await a.selectOption('nose');
  const photo=panel.locator('.ai-join-photo');
  await expect(photo.locator('.pin-a')).toBeVisible();
  const position=await photo.evaluate(el=>{
    const dot=el.querySelector('.pin-a');
    return {x:Math.round(parseFloat(dot.style.left)),y:Math.round(parseFloat(dot.style.top))};
  });
  await a.selectOption('torso');
  await panel.locator('[data-pick=A]').click();
  await photo.click({position});
  await expect(a).toHaveValue('nose');
  await panel.getByRole('button',{name:'Centrar petal en core'}).click();
  await expect(panel.locator('pre')).toContainText('around(core,10,z)');
  await panel.locator('[data-apply-join]').click();
  await expect(program).toHaveValue(/around\(core,10,z\)/,{timeout:30000});
  await expect(page.locator('.ai-compare-views')).toBeVisible();
  await page.locator('[data-revert-review]').click();
  await expect(program).toHaveValue(first);
  await page.locator('[data-replay-review]').click();
  await expect(state).toHaveAttribute('data-state','done',{timeout:30000});
  await expect(page.locator('.ai-outcome')).toContainText('97 tokens de salida originales');
  await expect(page.locator('.ai-corrections')).toContainText('ambas copias');
  await expect(program).toHaveValue(/around\(core,10,z\)/);
  await expect(page.locator('.ai-compare-views img[src]')).toHaveCount(2);
  expect(await view()).not.toEqual(previous);
  expect(await page.evaluate(()=>{
    const {camera,userObjects}=window.__LOWPOLY64_STATE__;
    camera.updateMatrixWorld(true);
    let extent=0;
    userObjects.traverse(node=>{
      if (!node.isMesh) return;
      const pos=node.geometry.getAttribute('position');
      const p=node.position.clone();
      for (let i=0;i<pos.count;i++) {
        p.fromBufferAttribute(pos,i).applyMatrix4(node.matrixWorld).project(camera);
        extent=Math.max(extent,Math.abs(p.x),Math.abs(p.y));
      }
    });
    return extent;
  })).toBeLessThan(1);
  await page.locator('[data-revert-review]').click();
  await expect(program).toHaveValue(first);
  expect(await view()).toEqual(previous);
  expect(requests).toHaveLength(0);
  await clean();
});

test('the saved Flash lamp keeps sealed profiles through ordinary editor save and reopen',async({page})=>{
  const {requests,clean}=await open(page);
  await page.locator('[data-profile=object]').click();
  await page.getByRole('button',{name:'Lámpara · 0 tokens'}).click();
  await expect(page.locator('.ai-object-plan [data-result]')).toContainText('856 △',{timeout:30000});
  const result=await page.evaluate(async()=>{
    const {serializeScene,deserializeScene}=await import('/src/modules/viewport/persistence.js');
    const {userObjects}=window.__LOWPOLY64_STATE__;
    const sample=()=>{
      let count=0,triangles=0,base;
      userObjects.traverse(mesh=>{
        if (!mesh.isMesh) return;
        count++;
        const g=mesh.geometry;
        triangles+=(g.index?.count ?? g.attributes.position.count)/3;
        if (mesh.userData.geometryType==='lathe') {
          const {capTop,capBottom}=mesh.userData.geometryParams;
          base=[capTop,capBottom,g.index.count/3];
        }
      });
      return {count,triangles,base};
    };
    const before=sample();
    await deserializeScene(JSON.parse(JSON.stringify(serializeScene())));
    return {before,after:sample()};
  });
  expect(result.before).toEqual({count:15,triangles:856,base:[true,true,60]});
  expect(result.after).toEqual(result.before);
  expect(requests).toHaveLength(0);
  await clean();
});

test('a one-line local edit animates the complete lamp arm and exports its fixed pivot offline',async({page})=>{
  const {requests,clean}=await open(page);
  await page.locator('[data-profile=object]').click();
  await page.getByRole('button',{name:'Lámpara · 0 tokens'}).click();
  const panel=page.locator('.ai-object-plan');
  await expect(panel.locator('[data-result]')).toContainText('856 △',{timeout:30000});
  await expect(panel.locator('[data-play]')).toBeHidden();
  await page.locator('.ai-paste summary').click();
  const edits=['arm2 | hinge(3s,z,joint2,-40) | carry(joint3,neck,shade,trim,bulb,glow)'];
  await page.locator('#ai-paste-json').fill(JSON.stringify({edits}));
  await page.locator('[data-apply-json]').click();
  await expect(panel.locator('[data-play]')).toBeVisible({timeout:30000});
  await expect(panel.locator('[data-result]')).toContainText('15 piezas · 856 △');
  const download=page.waitForEvent('download',{timeout:30000});
  await panel.locator('[data-object-glb]').click();
  const bytes=readFileSync(await (await download).path());
  const gltf=JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)));
  const joints=gltf.nodes.filter(n=>n.extras?.retrovisor_role==='joint');
  expect(joints.map(n=>n.extras.retrovisor_target)).toEqual(['arm2','joint3','neck','shade','trim','bulb','glow']);
  expect(gltf.animations).toHaveLength(1);
  expect(gltf.animations[0].channels).toHaveLength(7);
  for (const joint of joints) expect(joint.extras.retrovisor_pivot).toEqual(joints[0].extras.retrovisor_pivot);
  expect(requests).toHaveLength(0);
  await clean();
});

test('the Flash elbow replay and a different manual hinge are both free, editable and reversible',async({page})=>{
  const {key,requests,clean}=await open(page);
  await page.locator('[data-profile=object]').click();
  await key.fill(fake);
  await page.getByRole('button',{name:'Lámpara · 0 tokens'}).click();
  const panel=page.locator('.ai-object-plan'),play=panel.locator('[data-play]');
  const source=panel.locator('textarea'),back=page.locator('[data-revert-review]');
  const replay=page.getByRole('button',{name:'Ver animación de Flash · 0 tokens'});
  await expect(replay).toBeVisible({timeout:30000});
  const initial=await source.inputValue();
  await replay.click();
  await expect(play).toBeVisible({timeout:30000});
  await expect(source).toHaveValue(/arm2=.*fold\(4,z,joint2,-30\)/);
  await expect(page.locator('[data-review-status]')).toContainText('7 piezas · 4 s');
  await expect(page.locator('.ai-compare-views')).toBeHidden();
  await expect(page.locator('.ai-outcome')).toContainText('21 tokens de salida originales');
  await page.setViewportSize({width:390,height:844});
  await play.click();
  const studio=page.locator('#object-studio'),stop=studio.locator('[data-play-motion]');
  await expect(studio.locator('[data-hero]')).toBeInViewport({ratio:.99});
  await expect(stop).toBeInViewport({ratio:.99});
  await expect(stop).toHaveText(/^■ (?:Parar|Stop)$/);
  await expect(studio.locator('[data-timing-summary]')).toHaveText(/^7 (?:movimientos|motions) · 4 s$/);
  await stop.click();
  await expect(stop).toHaveText(/^▶ (?:Probar|Play)$/);
  await stop.click();
  await expect(stop).toHaveText(/^■ (?:Parar|Stop)$/);
  await studio.locator('[data-close]').click();
  await expect(studio).toHaveCount(0);
  await back.click();
  await expect(source).toHaveValue(initial);
  await expect(play).toBeHidden();
  await page.locator('[data-join]').click();
  await page.getByRole('button',{name:'Articular neck sobre joint3'}).click();
  await expect(page.locator('[data-join-part=A]')).toHaveValue('neck');
  await expect(page.locator('[data-join-part=B]')).toHaveValue('joint3');
  await expect(page.locator('[data-fold-axis]')).toHaveValue('x');
  const apply=page.locator('[data-apply-join]');
  await page.locator('[data-fold-angle]').fill('0');
  await expect(apply).toBeDisabled();
  await page.locator('[data-fold-angle]').fill('23');
  await page.locator('[data-fold-seconds]').fill('2');
  await expect(page.locator('.ai-join-panel pre')).toHaveText('neck | fold(2s,x,joint3,23)');
  await apply.click();
  await expect(play).toBeVisible({timeout:30000});
  await expect(page.locator('[data-review-status]')).toContainText('5 piezas · 2 s');
  await back.click();
  await expect(source).toHaveValue(initial);
  await expect(key).toHaveValue('');
  await expect(key).toHaveAttribute('placeholder',/Clave lista/);
  await expect(replay).toBeVisible();
  expect(requests).toHaveLength(0);
  await clean();
});

test('motion-only review shares measured choices, blocks changes to geometry and accepts a bounded model turn',async({page})=>{
  const {key,send,state,replies,requests,clean}=await open(page);
  const {lamp}=JSON.parse(readFileSync(new URL('../../src/data/psx/flash-assemblies.json',import.meta.url)));
  await page.locator('[data-profile=object]').click();
  await page.getByRole('button',{name:'Lámpara · 0 tokens'}).click();
  const panel=page.locator('.ai-object-plan'),start=page.locator('[data-improve]');
  const source=panel.locator('textarea'),data=page.locator('[data-review-data]');
  const only=page.locator('[data-motion-only]');
  await expect(start).toBeVisible({timeout:30000});
  const initial=await source.inputValue();
  await start.click();
  await expect(only).not.toBeChecked();
  await page.locator('#ai-focus').fill(lamp.review.focus);
  await expect(only).toBeChecked();
  await expect(page.locator('[data-keep-parts]')).toBeHidden();
  const question=await data.textContent();
  expect(question).not.toContain('paint(');
  expect(JSON.parse(question).connections.map(o=>o.arm)).toEqual(['arm2','neck']);
  await only.uncheck();
  await expect(data).toContainText('paint(');
  await page.locator('#ai-focus').fill('Anímala y cambia la forma');
  await expect(only).not.toBeChecked();
  await only.check();
  await page.locator('#ai-focus').fill(lamp.review.focus);
  await expect(data).toHaveText(question);
  await key.fill(fake);
  replies.push(success({edits:['base | spin(5s,x)','joint2 | hinge(5s,x,pin,36)']}));
  await clickKeyControl(page,send);
  await expect(state).toHaveAttribute('data-state','error',{timeout:30000});
  await expect(source).toHaveValue(initial);
  await expect(panel.locator('[data-play]')).toBeHidden();
  expect(requests).toHaveLength(1);
  const packet=requests[0].postDataJSON().messages;
  expect(packet[0].content).toContain('fold(');
  expect(packet[0].content).not.toContain('joint2');
  expect(packet[1].content[0].text).toBe(question);
  await start.click();
  await page.locator('#ai-focus').fill(lamp.review.focus);
  await expect(only).toBeChecked();
  await key.fill(fake);
  replies.push(success(lamp.review.reply));
  await clickKeyControl(page,send);
  await expect(panel.locator('[data-play]')).toBeVisible({timeout:30000});
  expect(requests).toHaveLength(2);
  await expect(source).toHaveValue(/fold\(4,z,joint2,-30\)/);
  await clean();
});

test('a failed live object offers a trusted line-only follow-up and protects successful rows against edits',async({page})=>{
  const {state,brief,requests,submit,replies,clean}=await open(page);
  const frame=page.frameLocator('.ai-key-slot iframe');
  const repair=frame.locator('#repair');
  await page.locator('[data-profile=object]').click();
  await brief.fill('Una lámpara de exploración secreta.');
  await expect(repair).toBeHidden();
  const bad={name:'Privado',program:['shell=box(1,.5,1) | paint(#FA3422)','glow=spark(.24) | top(shell)']};
  await submit(success(bad));
  await expect(state).toHaveAttribute('data-state','error');
  await expect(repair).toBeVisible();
  await expect(page.locator('.ai-repair-note')).toContainText('glow');
  await repair.evaluate(button=>button.click());
  expect(requests.length).toBe(1);
  expect(await count(page)).toBe(0);
  replies.push(success({edits:[[2,'glow=sphere(.24) | top(shell)']]}));
  await clickKeyControl(page,repair);
  await expect(state).toHaveAttribute('data-state','done',{timeout:45000});
  expect(requests.length).toBe(2);
  const payload=requests[1].postDataJSON();
  expect(payload.messages[1].content).toContain('glow=spark');
  expect(JSON.stringify(payload)).not.toMatch(/FA3422|shell=box|Privado|exploración|image_url/);
  expect(JSON.parse(payload.messages[1].content).broken).toHaveLength(1);
  await expect(repair).toBeHidden();
  await expect(page.locator('.ai-corrections')).toContainText('corrección del modelo');
  expect(JSON.parse(await page.locator('#ai-paste-json').inputValue())).toEqual(bad);
  const before=await page.evaluate(()=>window.__LOWPOLY64_STATE__.userObjects.children.map(o=>o.uuid));
  await submit(success(bad));
  await expect(repair).toBeVisible();
  replies.push(success({edits:[[1,'shell=sphere(.9)']]}));
  await clickKeyControl(page,repair);
  await expect(page.locator('.ai-outcome')).toContainText('cambia otra pieza');
  await expect(repair).toBeHidden();
  expect(await page.evaluate(()=>window.__LOWPOLY64_STATE__.userObjects.children.map(o=>o.uuid))).toEqual(before);
  await submit(success(bad));
  await expect(repair).toBeVisible();
  await page.locator('#ai-model').fill('other-model');
  await page.locator('#ai-model').blur();
  await expect(repair).toBeHidden();
  await brief.fill('Otro encargo');
  await page.locator('[data-reset-api]').click();
  await expect(repair).toBeHidden();
  expect(requests.length).toBe(5);
  await clean();
});

test('a follow-up invents a missing prop without sharing the people, their dialogue or the original brief',async({page})=>{
  const {state,brief,requests,submit,replies,clean}=await open(page);
  const retry=page.frameLocator('.ai-key-slot iframe').locator('#repair');
  const example=JSON.parse(readFileSync(new URL('../../src/data/psx/flash-shots.json',import.meta.url))).beacon;
  await page.locator('[data-profile=set]').click();
  await brief.fill(example.brief+' Encargo confidencial 975.');
  await submit(success(JSON.parse(example.raw)));
  await expect(state).toHaveAttribute('data-state','error');
  await expect(retry).toBeVisible();
  await expect(page.locator('.ai-repair-note')).toContainText('tank');
  await expect(page.locator('.ai-repair-note')).toContainText('detalles frontales');
  expect(requests).toHaveLength(1);
  expect(await count(page)).toBe(0);
  replies.push(success(JSON.parse(example.extra.raw)));
  await clickKeyControl(page,retry);
  await expect(state).toHaveAttribute('data-state','done',{timeout:85000});
  expect(requests.length).toBe(2);
  const body=requests[1].postDataJSON();
  expect(JSON.stringify(body)).not.toMatch(/farera|Inés|Mateo|tormenta|generador|confidencial|975|image_url|toolkit/);
  expect(JSON.parse(body.messages[1].content)).toEqual({missing:[{
    id:'tank',uses:['scenery'],size:[.55,1.1,.55],color:'#5E6C6E',material:'metal',
  }]});
  await expect(page.locator('.ai-dialogue')).toBeVisible();
  await expect(retry).toBeHidden();
  expect(JSON.parse(await page.locator('#ai-paste-json').inputValue())).toEqual(JSON.parse(example.raw));
  await clean();
});
