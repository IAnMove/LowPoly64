// Exercise the installed preview's extra CSP, not the Vite dev server.
// A fake LAN hostname is intercepted in Chromium. No provider is contacted.
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import { assignment } from './request.mjs';
import { challenges } from '../../src/modules/agent/benchmark.js';

const port=Number(process.argv[2]||5194);
assert.ok(Number.isInteger(port)&&port>0&&port<=65535);
const origin='http://127.0.0.1:'+port;
const ip='192.168.3.8:8080',endpoint='http://'+ip+'/v1/chat/completions';
const parent=await fetch(origin+'/es/?studio=ai&provider=deepseek');
assert.ok(parent.ok);
assert.doesNotMatch(await parent.clone().text(),/retrovisor-device/);
const privateRoute=await fetch(origin+'/__retrovisor_device/models',{method:'POST',redirect:'error'});
assert.equal(privateRoute.status,405);
assert.match(await parent.text(),/name="retrovisor-local-frame"/);
assert.doesNotMatch(parent.headers.get('content-security-policy'),/ http:(?:;| |$)|192\.168/);
for(const suffix of [ip,'example.org:8080','169.254.169.254:8080','192.168.3.8:8080?leak=x','192.168.3.8@remote.example:80']) {
  const r=await fetch(origin+'/__retrovisor_lan/'+suffix,{redirect:'manual'});
  assert.equal(r.status,404);
}
const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_EXECUTABLE_PATH||undefined,headless:true,
  args:['--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
try {
  const page=await browser.newPage({viewport:{width:1366,height:880}});
  const failures=[],posts=[],lookups=[];
  const modelsURL='http://'+ip+'/v1/models';
  await page.addInitScript(()=>{
    const next=requestAnimationFrame.bind(window);
    window.requestAnimationFrame=callback=>window.setTimeout(()=>next(callback),170);
    window.cancelAnimationFrame=handle=>clearTimeout(handle);
  });
  let policy;
  page.on('pageerror',error=>{failures.push('pageerror');console.log('pageerror',error.message.slice(0,125));});
  page.on('response',response=>{
    if(response.url().includes('/__retrovisor_lan/')) {
      policy=response.headers()['content-security-policy'];
      console.log('frame',response.status());
    }
  });
  page.on('console',message=>{
    if(message.type()==='error')console.log(message.text().slice(0,165));
    if(/Content Security Policy|CORS policy/i.test(message.text()))failures.push('CSP / CORS');
  });
  await page.route('**/*',route=>{
    const req=route.request();
    if(req.url().startsWith(origin+'/')&&req.method()==='GET')return route.continue();
    if(req.url()===modelsURL && req.method()==='GET') {
      lookups.push(req.headers().authorization==='Bearer example-credential');
      return route.fulfill({status:200,headers:{'Access-Control-Allow-Origin':'null'},
        json:{data:[{id:'muse-glimmer-1.5'},{id:'mistral-5-nano'},{id:'example-credential'},{id:'not a model'}]}});
    }
    if(req.url()===endpoint && req.method()==='POST') {
      console.log('recibida');
      posts.push(req.postDataJSON());
      return route.fulfill({status:200,headers:{'Access-Control-Allow-Origin':'null'},
        json:{model:'local-alias',choices:[{finish_reason:'stop',message:{content:JSON.stringify({name:'Tester',program:'case=box(1,1,1)'})}}]}});
    }
    failures.push('unexpected request');
    return route.abort();
  });
  await page.goto(origin+'/es/?studio=ai&provider=deepseek&reto=faro',{waitUntil:'domcontentloaded'});
  await page.waitForSelector('#ai-brief',{timeout:90000});
  assert.equal(await page.locator('.ai-key-slot iframe').count(),0);
  const settings=page.locator('#ai-settings'), open=page.locator('.ai-direct [data-ai-settings]');
  await open.click();
  await settings.locator('[data-server=local]').click();
  await settings.locator('[data-url]').fill('http://'+ip+'/v1');
  await settings.locator('[data-trust]').check();
  await settings.locator('[data-key]').fill('example-credential');
  await settings.locator('[data-save]').click();
  const frame=page.frameLocator('.ai-key-slot iframe');
  await frame.locator('#send:enabled').waitFor();
  assert.ok(policy.includes('connect-src '+endpoint+' '+modelsURL+';'));
  assert.equal(lookups.length,0);
  async function clickControl(id) {
    await page.locator('.ai-key-slot').evaluate(n=>n.scrollIntoView({block:'center'}));
    const control=frame.locator(id);
    await control.hover();
    await control.click({delay:80});
  }
  await clickControl('#list');
  const picker=page.locator('#ai-server-models');
  await picker.waitFor();
  assert.deepEqual(lookups,[true]);
  assert.equal(await picker.locator('option').count(),3);
  assert.equal(posts.length,0);
  const status=page.locator('[data-discovery-status]');
  await open.click();
  await settings.locator('[data-model]').fill('mi-modelo');
  await settings.locator('[data-save]').click();
  await page.locator('[data-discovery-status][data-missing]').waitFor();
  assert.match(await status.textContent(),/no aparece/);
  await frame.locator('#send:enabled').waitFor();
  await picker.selectOption('mistral-5-nano');
  assert.equal(await status.textContent(),'2 modelos disponibles');
  await page.locator('#ai-reasoning').selectOption('high');
  await page.locator('#ai-output').selectOption('16384');
  await picker.selectOption('muse-glimmer-1.5');
  assert.equal(await page.locator('#ai-output').inputValue(),'8192');
  assert.ok(policy.includes('sandbox allow-scripts'));
  await clickControl('#send');
  console.log('enviado',await page.locator('.ai-progress').getAttribute('data-state'));
  page.on('requestfailed',req=>console.log('interrupción',req.method(),req.failure()?.errorText));
  await page.waitForSelector('.ai-progress[data-state=done], .ai-progress[data-state=error]',{state:'attached',timeout:120000}).catch(async e=>{
    console.error('progreso',posts.length,failures,await page.evaluate(()=>[document.querySelector('.ai-progress')?.dataset.state,document.querySelector('.ai-outcome')?.textContent?.slice(0,140)]));
    throw e;
  });
  assert.deepEqual(failures,[]);
  assert.deepEqual(posts,[{model:'muse-glimmer-1.5',...assignment(challenges.find(c=>c.id==='faro')).payload}]);
  assert.equal(await page.locator('.ai-progress').getAttribute('data-state'),'done');
  assert.match(await page.locator('.ai-outcome').textContent(),/muse-glimmer-1\.5 y el servidor devolvió otro ID/);
  assert.equal((await page.locator('#ai-workspace').textContent()).includes('local-alias'),false);
  // A local replay keeps the approved destination and must not send a
  // second POST, even when the previous submission left a key in memory.
  await page.locator('[data-challenges]').click();
  await page.locator('#ai-challenge').selectOption('sol');
  await page.locator('[data-baseline=b]').click();
  await page.waitForFunction(()=>document.querySelector('.ai-outcome')?.textContent?.includes('DeepSeek V4.1 Flash'),
    undefined,{timeout:100000});
  assert.equal(await page.locator('.ai-progress').getAttribute('data-state'),'done');
  assert.match(await page.locator('.ai-direct [data-ai-model]').textContent(),/muse-glimmer-1\.5/);
  assert.equal(await frame.locator('#send').isEnabled(),true);
  assert.deepEqual(failures,[]);
  assert.equal(posts.length,1);
  assert.deepEqual(lookups,[true]);
  await open.click();
  await settings.locator('[data-forget]').click();
  await settings.locator('[data-close]').click();
  assert.equal(await page.locator('.ai-key-slot iframe').count(),0);
  console.log('OK · localhost · CSP · 1 envío simulado · 1 grabación sin cuota · sin conexión a proveedores');
} finally { await browser.close(); }
