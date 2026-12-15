import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { limitSoftwareRendering } from './helpers/scene-rendering.js';

const endpoint='https://api.deepseek.com/chat/completions';
const fake='sk-retrovisor-fictitious-test-only';
const otherKey='test-only.compatible+model_key';
const permitted=[endpoint,'https://models.example.org/team/v1/chat/completions','http://127.0.0.1:11434/v1/chat/completions'];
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
    await send.click();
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
  await key.fill('contraseña');
  await send.click();
  await expect(key).toHaveAttribute('aria-invalid','true');
  await key.fill(fake);
  await expect(send).toBeEnabled();
  await send.evaluate(button=>button.click());
  await expect(key).toHaveValue(fake);
  await clean();
  expect(requests.length).toBe(0);
  replies.push(success(fixture.plan.args));
  await send.click();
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
  await expect(page.locator('iframe[title*="DeepSeek"]')).toHaveCount(0);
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
  expect(await page.locator('#ai-endpoint').evaluate(field=>field.scrollWidth<=field.clientWidth)).toBe(true);
  await page.locator('[data-profile=object]').click();
  await brief.fill('Un portillo de metal');
  await expect(send).toHaveText('Crear objeto');
  await expect(send).toBeDisabled();
  await expect(key).toHaveValue('');
  await expect(page.locator('.ai-key-slot')).toBeInViewport();
  await key.fill(fake);
  await page.locator('[data-profile=actor]').click();
  await expect(key).toHaveValue('');
  await page.locator('[data-profile=object]').click();
  await key.fill(fake);
  await page.locator('.ai-paste summary').click();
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

test('changing provider or model discards the old credential and only the selected destination receives a POST',async({page})=>{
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
  await expect(send).toBeDisabled();
  await key.fill(fake);
  await api.fill('https://models.example.org/team/v1/');
  await name.fill('organization/Model-4:free');
  await name.blur();
  await expect(api).toHaveValue(address);
  await expect(key).toHaveValue('');
  await expect(send).toBeDisabled();
  await expect(fieldPage.locator('label')).toContainText('models.example.org');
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
  await expect(fieldPage.locator('label')).toContainText('api.deepseek.com');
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
  await expect(page.locator('.ai-key-slot iframe')).toHaveCount(0);
  await name.fill('qwen3:4b');
  await name.blur();
  await expect(key).toHaveValue('');
  await expect(send).toBeEnabled();
  expect(requests).toHaveLength(0);
  const reply=success({face:'young',outfit:'knit',era:'PS2'});
  const answer=reply.json.choices[0].message;
  answer.content='```json\n'+answer.content+'\n```';
  replies.push(reply);
  await send.click();
  await expect(state).toHaveAttribute('data-state','done',{timeout:45000});
  expect(requests).toHaveLength(1);
  expect(requests[0].url()).toBe('http://127.0.0.1:11434/v1/chat/completions');
  expect(requests[0].headers().authorization).toBeUndefined();
  expect(requests[0].postDataJSON().model).toBe('qwen3:4b');
  await expect(page.locator('.ai-current')).toContainText('qwen3:4b');
  await clean();
});
