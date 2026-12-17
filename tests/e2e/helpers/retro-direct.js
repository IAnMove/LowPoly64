import { test, expect } from '@playwright/test';
import { limitSoftwareRendering } from './scene-rendering.js';

export async function openDirect(page,suffix='',reply){
  test.setTimeout(460000);
  await limitSoftwareRendering(page);
  await page.addInitScript(()=>{
    if(window===window.top){
      localStorage.setItem('lowpoly64-lang','es');
      // Keep clipboard operations entirely in the page.
      Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.__brief=text;}}});
    }
  });
  const errors=[],posts=[];
  const origin=new URL(test.info().project.use.baseURL).origin;
  page.on('pageerror',err=>errors.push(err.message));
  page.on('console',m=>{if(/Shader Error|WebGL: INVALID|Framebuffer is incomplete/.test(m.text()))errors.push(m.text());});
  // Let Vite serve local modules without pausing hundreds of GETs on
  // a Playwright round trip. Intercept every external request and count
  // local POSTs too, including a mistaken call to a same-origin relay.
  page.on('request',req=>{
    if(req.method()==='POST')posts.push(req.postDataJSON());
  });
  const host=new URL(origin).host.replaceAll('.','\\.');
  await page.route(new RegExp('^https?://(?!'+host+'/)|/chat/completions(?:[?#]|$)'),async route=>{
    const req=route.request();
    if(req.method()==='POST'){
      if(reply&&posts.length===1&&req.url()==='https://api.deepseek.com/chat/completions')
        return route.fulfill({status:200,headers:{'Access-Control-Allow-Origin':'null'},
          json:{choices:[{finish_reason:'stop',message:{content:JSON.stringify(reply)}}],
            usage:{prompt_tokens:1024,completion_tokens:550}}});
      return route.abort();
    }
    return route.abort();
  });
  await page.goto('/?studio=ai&provider=deepseek'+suffix,{waitUntil:'domcontentloaded',timeout:280000});
  await page.waitForFunction(()=>window.__LOWPOLY64_READY__,null,{timeout:165000});
  await expect(page.locator('[data-profile=set]')).toBeVisible({timeout:165000});
  if(!suffix)await page.locator('[data-profile=set]').click();
  else await expect(page.locator('.ai-realms')).toBeVisible({timeout:115000});
  return ()=>{expect(errors).toEqual([]);expect(posts).toHaveLength(reply?1:0);return posts[0];};
}
