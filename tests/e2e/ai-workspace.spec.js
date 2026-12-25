import { test, expect } from '@playwright/test';
import { randomBytes } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { readFileSync } from 'node:fs';
import { createCompanionServer } from '../../server/agent/companion.js';
import { limitSoftwareRendering } from './helpers/scene-rendering.js';
import { pairPage } from './helpers/companion.js';
import { spanish } from './helpers/spanish.js';

test.use(spanish);

test('AI builds in the requesting tab, restores stopped changes, and groups undo and redo', async ({page, baseURL}) => {
  test.setTimeout(240_000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const jobs = [];
  const origin = new URL(baseURL).origin;
  // Only replace the provider process. Exercise HTTP streaming, the real MCP
  // profile, browser WebSocket, object creation and history end to end.
  const companion = createCompanionServer({
    port: 0, token: randomBytes(32).toString('hex'), allowedOrigins:[origin],
    commandTimeoutMs: 65000, heartbeatTimeoutMs: 90000,
    launchFlash(options) {
      const job = Object.assign(new EventEmitter(), options, {
        stdout: new PassThrough(), stderr: new PassThrough(),
        kill() { this.killed = true; this.emit('close',null); },
      });
      jobs.push(job);
      return job;
    },
  });
  const {port} = await companion.listen();
  const command = async (job, name, args, url = job.url) => fetch(url, {
    method:'POST',
    headers: {authorization:'Bearer '+job.token, 'content-type':'application/json', accept:'application/json, text/event-stream'},
    body: JSON.stringify({jsonrpc:'2.0', id:1, method:'tools/call', params:{name, arguments:args}}),
  });
  const addFloor = async job => {
    const response = await command(job, 'add_terrain', {name:'Isla',size:[12,12],style:'plain',color:'#567743'});
    expect(response.status).toBe(200);
    expect(await response.text()).toContain('Isla');
  };
  const names = () => page.evaluate(() => window.__LOWPOLY64_STATE__.userObjects.children.map(n=>n.userData.name || n.name));
  try {
    const base = 'http://127.0.0.1:' + port;
    const headers = {origin, authorization:'Bearer '+companion.config.token};
    await pairPage(page, companion.config.token);
    const config = await page.request.get(base + '/agent/config', {headers});
    const status = await page.request.get(base + '/assistant/status', {headers});
    const json = await status.json();
    json.flash.installed = true;
    await page.route('**/agent/config', route => route.fulfill({response:config}));
    await page.route('**/assistant/status', route => route.fulfill({response:status,json}));
    await limitSoftwareRendering(page);
    await page.goto('/?demo=faro',{waitUntil:'domcontentloaded',timeout:120000});
    await page.waitForFunction(()=>window.__LOWPOLY64_STATE__?.userObjects.children.length===4,null,{timeout:90000});
    const old = await names();
    const tab = page.locator('#workspace-ai-tab');
    await tab.click();
    await expect(page.locator('.ai-connection')).toHaveAttribute('data-ready','true',{timeout:60000});
    await page.locator('#ai-workspace [data-mode=chat]').click();
    await expect(page.locator('.rv-agent-panel')).toBeVisible();
    await page.locator('#ai-workspace [data-mode=flash]').click();
    await page.locator('.ai-examples button').first().click();
    await page.locator('.ai-generate').click();
    await expect.poll(()=>jobs.length).toBe(1);
    expect(await names()).toEqual([]);
    expect((await command(jobs[0],'get_scene_summary',{},jobs[0].url.split('?')[0])).status).toBe(401);
    await addFloor(jobs[0]);
    await expect.poll(names).toEqual(['Isla']);
    await page.locator('.ai-stop').click();
    await expect.poll(names).toEqual(old);
    await expect.poll(()=>jobs[0].killed).toBe(true);
    expect((await command(jobs[0],'get_scene_summary',{})).status).toBe(401);
    await page.locator('#ai-brief').press('Control+Enter');
    await expect.poll(()=>jobs.length).toBe(2);
    await addFloor(jobs[1]);
    await command(jobs[1],'set_camera',{position:[3,3,7],target:[0,1,0],fov:48});
    jobs[1].emit('close',0);
    await expect(page.locator('.ai-progress')).toHaveAttribute('data-state','done');
    await expect(page.locator('#ai-mode')).toHaveValue('edit');
    await page.locator('.ai-return').click();
    await page.locator('#scene-undo').click();
    await expect.poll(names).toEqual(old);
    await page.locator('#scene-redo').click();
    await expect.poll(names).toEqual(['Isla']);
    await tab.click();
    await page.locator('#ai-brief').fill('Añade otra isla');
    await page.locator('.ai-generate').click();
    await expect.poll(()=>jobs.length).toBe(3);
    await addFloor(jobs[2]);
    await expect.poll(names).toHaveLength(2);
    jobs[2].emit('close',1);
    await expect(page.locator('.ai-progress')).toHaveAttribute('data-state','error');
    expect(await names()).toEqual(['Isla']);
    await page.locator('.ai-generate').click();
    await expect.poll(()=>jobs.length).toBe(4);
    await addFloor(jobs[3]);
    await page.locator('.ai-keep').click();
    await expect(page.locator('.ai-current')).toContainText('Resultado parcial');
    await expect.poll(()=>jobs[3].killed).toBe(true);
    await expect.poll(names).toHaveLength(2);
    await page.locator('#scene-undo').click();
    await expect.poll(names).toEqual(['Isla']);
    await page.locator('.ai-examples').getByText('Calle PSX').click();
    await expect(page.locator('#ai-mode')).toHaveValue('psx');
    await expect(page.locator('#ai-brief')).toHaveValue('Una calle de Hong Kong de noche con lluvia y un deportivo plateado.');
    await page.locator('.ai-generate').click();
    await expect.poll(()=>jobs.length).toBe(5);
    expect(new URL(jobs[4].url).searchParams.get('profile')).toBe('psx');
    expect((await command(jobs[4],'get_scene_summary',{},jobs[4].url.replace('=psx','=scene'))).status).toBe(401);
    const plan=JSON.parse(readFileSync(new URL('../../src/data/psx/street.json', import.meta.url)));
    const built=await command(jobs[4],'compose_psx',plan);
    expect(await built.text()).toContain('compose_psx');
    const event=(type,part)=>jobs[4].stdout.write(JSON.stringify({type,part})+'\n');
    event('tool_use',{tool:'retrovisor_compose_psx',callID:'street',state:{status:'completed'}});
    event('step_finish',{tokens:{input:120,output:195,reasoning:30,cache:{read:100,write:0},total:445}});
    jobs[4].emit('close',0);
    await expect(page.locator('.ai-progress')).toHaveAttribute('data-state','done');
    await expect.poll(names).toHaveLength(23);
    await expect(page.locator('.ai-usage summary')).toHaveText('445 tokens en total · 1 llamada MCP');
    await page.locator('.ai-usage summary').click();
    await expect(page.locator('.ai-usage p')).toContainText('195 de salida');
    const view=()=>page.evaluate(async()=> (await import('/src/modules/viewport/scene-settings.js')).sceneSettings());
    const generated=await names(), night=await view();
    await page.locator('.ai-remix summary').click();
    await page.locator('.ai-remix [name=light]').selectOption('day');
    await page.locator('.ai-remix [name=traffic]').selectOption('empty');
    await page.locator('.ai-remix [name=hero]').selectOption('none');
    await page.locator('.ai-remix button').click();
    // This transition rebuilds the whole street and its textures in WebGL.
    await expect(page.locator('.ai-remix [role=status]')).toContainText('Sin llamadas',{timeout:30000});
    await expect.poll(names).toHaveLength(20);
    expect(jobs).toHaveLength(5);
    const day=await view();
    expect(day.lighting.sky).not.toEqual(night.lighting.sky);
    expect(day.camera.position).not.toEqual(night.camera.position);
    await page.locator('.ai-return').click();
    await page.locator('#scene-undo').click();
    await expect.poll(names).toEqual(generated);
    expect(await view()).toEqual(night);
    await page.locator('#scene-redo').click();
    await expect.poll(names).toHaveLength(20);
    expect(await view()).toEqual(day);
    await page.locator('#scene-undo').click();
    await page.locator('#scene-undo').click();
    await expect.poll(names).toEqual(['Isla']);
    await tab.click();
    await page.locator('.ai-retro-picks [data-profile=object]').click();
    await expect(page.locator('#ai-mode')).toHaveValue('object');
    await page.locator('#ai-brief').fill('Un jarrón verde con una banda crema.');
    await page.locator('.ai-generate').click();
    await expect.poll(()=>jobs.length).toBe(6);
    const workshop = jobs[5];
    expect(new URL(workshop.url).searchParams.get('profile')).toBe('object');
    expect(workshop.prompt).toBe('Un jarrón verde con una banda crema.');
    const make = async (args) => {
      const http = await command(workshop,'make_object',args);
      const event = (await http.text()).split('\n').find((l)=>l.startsWith('data:'));
      return JSON.parse(event.slice(5)).result;
    };
    const rough = await make({name:'Jarron',program:'jar=lathe(1,2,1,.6,0,1,.5,.5,1)\ntrim=band(jar,.5,.4) | paint(trim)'});
    expect(rough.structuredContent.data.line).toBe(2);
    expect(await names()).toEqual([]);
    const builtJar = await make({draft:rough.structuredContent.data.draft,
      replace:[{line:2,text:'trim=band(jar,.4,.5) | paint(trim)'}]});
    expect(builtJar.structuredContent.data.inserted).toBe(true);
    expect((await make({program:'box=box(1,1,1)'})).isError).toBe(true);
    workshop.emit('close',0);
    await expect(page.locator('.ai-progress')).toHaveAttribute('data-state','done');
    await expect.poll(names).toEqual(['Jarron']);
    const objectPanel = page.locator('.ai-object-plan');
    await expect(objectPanel).toBeVisible();
    await expect(objectPanel.locator('textarea')).toHaveValue(/band\(jar,.4,.5\)/);
    await objectPanel.locator('[data-edit]').click();
    await expect(page.locator('#object-studio [data-add]')).toBeEnabled();
    expect(JSON.parse(await page.locator('#os-json').inputValue()).parts[1].shape).toBe('band');
    await page.locator('#object-studio [data-close]').click();
    await page.locator('.ai-return').click();
    await page.locator('#scene-undo').click();
    await expect.poll(names).toEqual(['Isla']);
    expect(errors).toEqual([]);
  } finally { await page.close(); await companion.close(); }
});
