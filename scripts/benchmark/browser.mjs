import { chromium } from '@playwright/test';
import { build } from 'vite';
import { fileURLToPath } from 'node:url';

export async function bundle(name) {
  const built=await build({
    configFile:false,root:fileURLToPath(new URL('../..',import.meta.url)),publicDir:false,logLevel:'error',
    // An IIFE has no import.meta.url. The compiler inlines both original
    // atlases as data: images, so supply a valid base for the URL constructor.
    define:{'import.meta.url':JSON.stringify('https://retrovisor.invalid/')},
    build:{write:false,target:'es2022',minify:true,lib:{
      entry:fileURLToPath(new URL('./'+name+'.js',import.meta.url)),formats:['iife'],name:'RetrovisorLab',
    }},
  });
  const js=(Array.isArray(built)?built[0]:built).output.filter(asset=>asset.type==='chunk');
  if(js.length!==1 || !js[0].code)throw Error('No se pudo aislar el visor.');
  return js[0].code;
}

export async function launch() {
  const browser=await chromium.launch({
    executablePath:process.env.PLAYWRIGHT_EXECUTABLE_PATH||undefined,headless:true,
    args:['--enable-unsafe-swiftshader','--disable-dev-shm-usage'],
  });
  try {
    const context=await browser.newContext({deviceScaleFactor:1,viewport:{width:980,height:980},serviceWorkers:'block',offline:true});
    await context.route(/^https?:/,request=>request.abort());
    return {context,close:()=>browser.close()};
  } catch(error) {
    await browser.close();
    throw error;
  }
}

export async function bake(context,script,input) {
  const page=await context.newPage();
  let errors=0;
  try {
    page.on('pageerror',()=>errors++);
    page.on('console',m=>{ if(/Shader Error|WebGL: INVALID|Framebuffer is incomplete/.test(m.text()))errors++; });
    await page.setContent('<!DOCTYPE html><html><body style="margin:0"></body></html>');
    await page.addScriptTag({content:script});
    const result=await page.evaluate(opts=>window.retrovisorBake(opts),input);
    if(errors)throw Error('Fallo al mostrar la escena en WebGL');
    return result;
  } finally { await page.close(); }
}
