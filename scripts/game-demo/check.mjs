// Make thumbnails from the actual GLBs. Test the final file offline,
// including the downloads, comparison, orbit and phone layout.
import assert from 'node:assert/strict';
import { readFile,writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import JSZip from 'jszip';

const folder = new URL('../../artifacts/asset-lab/',import.meta.url);
const file = new URL('Retrovisor-Assets.html',folder);
const zip = await JSZip.loadAsync(await readFile(new URL('Retrovisor-Assets.zip',folder)));
const keys = ['kestrel','mareas','lucerna','fox'];
const browser = await chromium.launch({
  executablePath:process.env.PLAYWRIGHT_EXECUTABLE_PATH || undefined,
  args:['--enable-unsafe-swiftshader'],
});
const problems = [];
async function open(width,height) {
  const page = await browser.newPage({ viewport:{width,height}, reducedMotion:'reduce' });
  page.on('pageerror',error=>{problems.push(error.message);console.error(error.message);});
  page.on('console',message=>{
    if (message.type()==='error') {
      problems.push(message.text());
      console.error(message.text().slice(0,200));
    }
  });
  await page.route(/^(https?|wss?):/,route=>{
    problems.push('Unexpected request');
    return route.abort();
  });
  await page.goto(file.href);
  await page.waitForSelector('body[data-ready="kestrel-ps3"]',{timeout:45000});
  return page;
}

async function paint(page) {
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
}
async function pixels(page) {
  await paint(page);
  return page.evaluate(()=>{
    const canvas=document.createElement('canvas');
    canvas.width=128;canvas.height=96;
    const c=canvas.getContext('2d');
    c.drawImage(document.querySelector('canvas'),0,0,128,96);
    return canvas.toDataURL();
  });
}
async function choose(page,selector,ready) {
  await page.locator(selector).click();
  await page.waitForSelector('body[data-ready="'+ready+'"]',{timeout:30000});
  await paint(page);
}

async function thumbnail(page) {
  return page.evaluate(()=>{
    const src = document.querySelector('canvas');
    const canvas = document.createElement('canvas');
    const c = canvas.getContext('2d');
    canvas.width=src.width;
    canvas.height=src.height;
    c.drawImage(src,0,0);
    const pixels=c.getImageData(0,0,src.width,src.height).data;
    let x0=src.width, y0=src.height, x1=0, y1=0;
    for (let y=0;y<src.height;y++) for (let x=0;x<src.width;x++) {
      if (pixels[4*(y*src.width+x)+3]<150) continue;
      x0=Math.min(x,x0);x1=Math.max(x,x1);
      y0=Math.min(y,y0);y1=Math.max(y,y1);
    }
    const w=x1-x0+1,h=y1-y0+1;
    if (w<80 || h<80) throw Error('Missing 3D preview');
    canvas.width=192;
    canvas.height=144;
    const scale=Math.min(188/w,140/h);
    c.imageSmoothingQuality='high';
    c.drawImage(src,x0,y0,w,h,(192-scale*w)/2,(144-scale*h)/2,scale*w,scale*h);
    return canvas.toDataURL('image/webp',.94);
  });
}
async function compareDownload(page,key,look,ext,selector) {
  const [file]=await Promise.all([page.waitForEvent('download'),page.locator(selector).click()]);
  assert.equal(file.suggestedFilename(),key+'-'+look+'.'+ext);
  const bytes=await readFile(await file.path());
  const target=await zip.file(look+'/'+key+'.'+ext).async('nodebuffer');
  assert.ok(bytes.equals(target),'Incorrect '+ext+' download');
  await file.delete();
}
async function capture(page,name) {
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth &&
    document.documentElement.scrollHeight <= innerHeight && document.querySelector('canvas').clientHeight>190));
  await page.screenshot({path:fileURLToPath(new URL(name+'.jpg',folder)),quality:93});
}

try {
  let page=await open(960,740);
  const thumbnails={};
  for (const id of keys) {
    await choose(page,'[data-id="'+id+'"]',id+'-ps3');
    thumbnails[id]=await thumbnail(page);
    console.log('Rendered',id);
  }
  await page.close();
  const raw=await readFile(file,'utf8');
  const slot = /(<script type="application\/json" id="thumbs">)[^<]*(<\/script>)/;
  assert.ok(slot.test(raw));
  await writeFile(file,raw.replace(slot,(_,start,end)=>start+JSON.stringify(thumbnails)+end));
  page=await open(1400,900);
  await paint(page);
  assert.equal(await page.locator('#models img').count(),4);
  await capture(page,'Visor');
  const start=await pixels(page);
  const stage=await page.locator('canvas').boundingBox();
  await page.mouse.move(stage.width*.45,stage.y+stage.height*.45);
  await page.mouse.down();
  await page.mouse.move(stage.width*.57,stage.y+stage.height*.5,{steps:6});
  await page.mouse.up();
  assert.notEqual(start,await pixels(page));
  await page.locator('#reset').click();
  const centered=await pixels(page);
  for (const control of ['light','wire']) {
    await page.locator('#'+control).click();
    assert.notEqual(centered,await pixels(page));
    await page.locator('#'+control).click();
  }
  await page.locator('#motion').click();
  assert.notEqual(centered,await pixels(page));
  await page.locator('#motion').click();
  await choose(page,'#compare','kestrel-ps3-split');
  await capture(page,'Visor-comparar');
  const split=await pixels(page);
  await page.locator('[type="range"]').focus();
  await page.keyboard.press('PageDown');
  assert.notEqual(split,await pixels(page));
  await choose(page,'#compare','kestrel-ps3');
  for(const key of keys) {
    await choose(page,'[data-id="'+key+'"]',key+'-ps3');
    for (const look of ['ps2','ps2plus','ps3']) {
      await choose(page,'[data-look="'+look+'"]',key+'-'+look);
      await compareDownload(page,key,look,'glb','#download');
      await page.locator('#source').click();
      assert.equal(await page.locator('code').textContent(),(await zip.file(look+'/'+key+'.txt').async('string')).trimEnd());
      await compareDownload(page,key,look,'txt','#recipe');
      await page.keyboard.press('Escape');
    }
    console.log('GLB and TXT downloads verified',key);
  }
  await page.close();
  page=await open(390,844);
  await choose(page,'[data-id="mareas"]','mareas-ps3');
  await capture(page,'Visor-movil');
  await page.setViewportSize({width:320,height:660});
  await choose(page,'[data-look="ps2plus"]','mareas-ps2plus');
  await capture(page,'Visor-compacto');
  await page.close();
  assert.deepEqual(problems,[]);
  console.log('OK · offline viewer · 12 GLBs · 12 programs · 3 viewports');
} finally { await browser.close(); }
