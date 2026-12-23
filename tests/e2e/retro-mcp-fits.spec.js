import { test, expect } from '@playwright/test';
import { randomBytes } from 'node:crypto';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { createCompanionServer } from '../../server/agent/companion.js';
import { limitSoftwareRendering } from './helpers/scene-rendering.js';
import { pairPage } from './helpers/companion.js';

// Exercise the real MCP catalogue, retry transport and WebSocket on a
// private ephemeral companion. No external model or existing editor is used.
test('a compact set client can discover a bevel, repair one field and inspect the resulting contact',async({page,baseURL})=>{
  test.setTimeout(180000);
  const token=randomBytes(32).toString('hex'),origin=new URL(baseURL).origin;
  const companion=createCompanionServer({host:'127.0.0.1',port:0,token,allowedOrigins:[origin]});
  const {port}=await companion.listen();
  const base='http://127.0.0.1:'+port;
  const client=new Client({name:'Retrovisor test',version:'1'});
  const transport=new StreamableHTTPClientTransport(new URL(base+'/mcp?profile=set'),
    {requestInit:{headers:{authorization:'Bearer '+token}}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  try{
    await client.connect(transport);
    const {tools}=await client.listTools();
    expect(tools.map(t=>t.name)).toEqual(['compose_set']);
    const {items,actors}=tools[0].inputSchema.properties;
    expect(items.items.properties.bevel.minimum).toBe(0);
    expect(items.items.properties.finish.properties.pattern.enum).toContain('fold');
    expect(actors.items.properties.twist.minimum).toBe(-55);
    expect(actors.items.properties.outfit.enum).toContain('overalls');
    const config=await page.request.get(base+'/agent/config',{headers:{origin,authorization:'Bearer '+token}});
    await pairPage(page,token);
    await page.route('**/agent/config',route=>route.fulfill({response:config}));
    await limitSoftwareRendering(page);
    await page.goto('/',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.__LOWPOLY64_READY__&&document.documentElement.dataset.editorSession);
    expect(companion.registry.sessions.size).toBe(1);
    const send=async args=>(await client.callTool({name:'compose_set',arguments:args})).structuredContent;
    const rejected=await send({ground:'none',items:[
      {kind:'beam',x:0,z:0,end:[0,.51,0],radius:.026},
      {kind:'box',label:'pad',x:0,y:.56,z:0,size:[.2,.04,.16],bevel:.3,material:'leather'},
    ],actors:[{x:1,z:0,twist:17,outfit:'overalls',hat:'flat',targets:{rightHand:[1,1,1.7]}}]});
    expect(rejected.ok).toBe(false);
    expect(rejected.error.draft).toMatch(/^[a-f0-9]{24}$/);
    expect(await page.evaluate(()=>window.__LOWPOLY64_STATE__.userObjects.children.length)).toBe(0);
    const result=await send({fix:{draft:rejected.error.draft,changes:{'/items/1/bevel':.012}}});
    expect(result.ok).toBe(true);
    expect(result.data.fitCount).toBe(1);
    expect(result.data.fits[0]).toMatchObject({kind:'joint',item:0,support:1,end:1,gap:.03});
    expect(result.data.contacts[0].path).toBe('/actors/0/targets/rightHand');
    expect(result.data.contacts[0].gap).toBeGreaterThan(.8);
    const triangles=await page.evaluate(()=>{
      const geo=window.__LOWPOLY64_STATE__.userObjects.getObjectByName('pad').children[0].children[0].geometry;
      return (geo.index?.count??geo.attributes.position.count)/3;
    });
    expect(triangles).toBeGreaterThan(12);
    expect(errors).toEqual([]);
  }finally{
    await client.close();
    await companion.close();
  }
});
