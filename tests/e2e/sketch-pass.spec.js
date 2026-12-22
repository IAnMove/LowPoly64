import {test, expect} from '@playwright/test';
import {openDirect,clickKeyControl} from './helpers/retro-direct.js';

const stages={sketches:[
  {name:'Primera idea',draw:['a #AB3344 ball 0,10,0 30,20,12']},
  {name:'Prisma abierto',size:[60,30,40],focus:['main'],draw:[
    'main #27827A box 0,14,0 60,28,40','port* #FFBB33 ball 21,14,19 6,6,6']},
  {name:'Descartada',program:['a=box(1,1,1)']},
]};
const finish={edits:['beam #CA6565 box 0,28,0 40,7,24']};
const board='.ai-sketch-board', list='.ai-sketch-list button';
const count=page=>page.evaluate(()=>window.__LOWPOLY64_STATE__.userObjects.children.length);
const success=page=>expect(page.locator('.ai-progress')).toHaveAttribute('data-state','done',{timeout:45000});

async function start(page){
  const check=await openDirect(page,'&libre=1',undefined,'[data-geometry=draw]');
  await page.locator('[data-profile=object]').click();
  await page.locator('#ai-brief').fill('Un prisma de cobre');
  await expect(page.locator('#ai-process')).toHaveValue('simple');
  return check;
}

test('quality separates sketch approval from finish, limits each call and sends only the selected strokes',async({page})=>{
  const errors=[],posts=[],answers=[stages,finish];
  page.on('pageerror',e=>errors.push(e.message));
  await start(page);
  await page.route('https://api.deepseek.com/chat/completions',async route=>{
    const req=route.request();
    if(req.method()!=='POST'||!answers.length)return route.abort();
    posts.push(req.postDataJSON());
    return route.fulfill({status:200,headers:{'Access-Control-Allow-Origin':'null'},json:{
      usage:{prompt_tokens:120,completion_tokens:320},
      choices:[{finish_reason:'stop',message:{content:JSON.stringify(answers.shift())}}]}});
  });
  const panel=page.locator(board);
  const frame=page.frameLocator('.ai-key-slot iframe'),send=frame.locator('#send');
  const budget=page.locator('#ai-output');
  await budget.selectOption('2048');
  await page.locator('#ai-process').selectOption('quality');
  await frame.locator('#key').fill('sk-retrovisor-fictitious-test-only');
  await expect(send).toHaveText('Crear 3 bocetos');
  await clickKeyControl(page,send);
  await success(page);
  expect(await count(page)).toBe(0);
  expect(posts).toHaveLength(1);
  expect(posts[0].max_tokens).toBe(2048);
  expect(posts[0].messages[0].content).toContain('"sketches"');
  expect(posts[0].messages[1].content).toBe('Un prisma de cobre');
  await expect(panel).toBeVisible();
  await expect(page.locator(list)).toHaveCount(2);
  await expect(panel.locator('.ai-sketch-errors')).toBeVisible();
  await expect(send).toBeDisabled();
  await page.locator(list).nth(1).click();
  await expect(send).toHaveText('Desarrollar boceto B');
  await expect(panel.locator('.ai-sketch-detail')).toContainText('Prisma abierto');
  const preview=panel.locator('canvas').nth(1);
  const inspect=()=>preview.evaluate(c=>{
    const pixels=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
    if(!c.originalDrawing)c.originalDrawing=pixels;
    return {
      populated:pixels.some(n=>n>0),
      original:pixels.every((n,i)=>n===c.originalDrawing[i]),
    };
  });
  const original=async()=>(await inspect()).original;
  expect((await inspect()).populated).toBe(true);
  const tune=panel.locator('.ai-sketch-focus'),pick=panel.locator('#ai-sketch-priority');
  const direction=panel.locator('#ai-sketch-direction');
  await tune.locator('summary').click();
  await preview.click();
  await expect(pick).toHaveValue('main');
  await pick.selectOption('port');
  await expect(panel.locator('#ai-sketch-coverage')).toContainText('%');
  await expect.poll(original).toBe(false);
  await direction.fill('sk-secret-imaginary-key');
  await expect(direction).toHaveValue('');
  await direction.fill('Ilumina ambos ojos.');
  await page.locator(list).first().click();
  await expect(pick).toHaveValue('');
  await expect(direction).toHaveValue('');
  await page.locator(list).nth(1).click();
  await expect(pick).toHaveValue('port');
  await expect(direction).toHaveValue('Ilumina ambos ojos.');
  await tune.locator('summary').click();
  await expect(tune).toHaveJSProperty('open',false);
  await expect.poll(original).toBe(true);
  await panel.locator('[data-sketch-view]').selectOption('side');
  await expect.poll(original).toBe(false);
  await budget.selectOption('4096');
  expect(posts).toHaveLength(1);
  await clickKeyControl(page,send);
  await expect(panel).toBeHidden();
  await success(page);
  expect(await count(page)).toBeGreaterThan(0);
  expect(posts).toHaveLength(2);
  expect(posts[1].max_tokens).toBe(4096);
  const payload=JSON.parse(posts[1].messages[1].content);
  expect(payload.plan.draw).toEqual(stages.sketches[1].draw);
  expect(payload.keepVisible).toEqual(['port']);
  expect(payload.priorityPart).toBe('port');
  expect(payload.focus).toBe('Ilumina ambos ojos.');
  expect(payload.visiblePctIdFrontAngle).toEqual([['port',expect.any(Number),expect.any(Number)]]);
  expect(payload.sizeXYZcm).toHaveLength(3);
  expect(JSON.stringify(payload)).not.toMatch(/Primera idea|Descartada|image_url|sketches/);
  const actual=JSON.parse(await page.locator('#ai-paste-json').inputValue());
  expect(actual.draw).toEqual([...stages.sketches[1].draw,...finish.edits]);
  await expect(page.locator('[data-drawing] [data-visibility]')).toContainText('del boceto al acabado · port');
  await expect(page.locator('.ai-usage summary')).toContainText('880 tokens');
  await expect(page.locator('.ai-usage summary')).toContainText('2 peticiones');
  await page.locator('[data-resume-sketch]').click();
  await expect(page.locator(list)).toHaveCount(2);
  await expect(send).toBeDisabled();
  await page.locator(list).first().click();
  await expect(send).toHaveText('Desarrollar boceto A');
  expect(posts).toHaveLength(2);
  const session=page.locator('.ai-session-tokens');
  await expect(session.locator('summary')).toContainText('880 tokens');
  await session.locator('summary').click();
  await expect(session).toContainText('Bocetos · 440 tokens');
  await expect(session).toContainText('Acabado · 440 tokens');
  await page.locator('[data-profile=actor]').click();
  await expect(session.locator('summary')).toContainText('880 tokens');
  expect(errors).toEqual([]);
});

test('local sketches on mobile stay editable without a key and survive a rejected finish',async({page})=>{
  await page.setViewportSize({width:360,height:800});
  const check=await start(page);
  await page.locator('#ai-process').selectOption('quality');
  const paste=page.locator('.ai-paste'),json=page.locator('#ai-paste-json');
  const apply=async body=>{
    if(!await json.isVisible())await paste.locator('summary').click();
    await json.fill(JSON.stringify(body));
    await page.locator('[data-apply-json]').click();
  };
  await apply(stages);
  await expect(page.locator(board)).toBeVisible();
  expect(await page.locator(board).evaluate(n=>n.scrollWidth-n.clientWidth)).toBeLessThan(3);
  await page.locator(list).nth(1).click();
  await page.locator('.ai-sketch-focus summary').click();
  await page.locator('#ai-sketch-priority').selectOption('port');
  expect(await page.locator(board).evaluate(n=>n.scrollWidth-n.clientWidth)).toBeLessThan(3);
  await page.locator('[data-open-sketch]').click();
  await success(page);
  await expect(page.locator('.ai-object-plan')).toBeVisible();
  const previous=await count(page);
  expect(previous).toBeGreaterThan(0);
  await expect(page.locator(board)).toBeVisible();
  await paste.locator('summary').click();
  await page.locator('[data-copy-brief]').click();
  const text=await page.evaluate(()=>window.__brief);
  expect(text).toContain('Prisma abierto');
  expect(text).not.toContain('Primera idea');
  await apply({remove:['main']});
  await expect(page.locator('.ai-progress')).toHaveAttribute('data-state','error');
  expect(await count(page)).toBe(previous);
  await expect(page.locator(list).nth(1)).toHaveAttribute('aria-pressed','true');
  await apply(finish);
  await success(page);
  await expect(page.locator(board)).toBeHidden();
  expect(JSON.parse(await json.inputValue()).draw).toEqual([...stages.sketches[1].draw,...finish.edits]);
  await expect(page.locator('#ai-brief')).toBeEditable();
  check();
});

test('simple stays a single compact request and never opts into another paid step',async({page})=>{
  const check=await openDirect(page,'&libre=1&trazo=paint',stages.sketches[0],'[data-geometry=draw]');
  await page.locator('#ai-brief').fill('Una veleta de latón');
  await page.locator('#ai-output').selectOption('1024');
  const frame=page.frameLocator('.ai-key-slot iframe');
  await frame.locator('#key').fill('sk-retrovisor-fictitious-test-only');
  await clickKeyControl(page,frame.locator('#send'));
  await success(page);
  const post=check();
  expect(post.max_tokens).toBe(1024);
  expect(post.messages[0].content).toContain('8-12 strings');
  expect(post.messages[0].content).not.toContain('sketches');
  await expect(page.locator(board)).toBeHidden();
});

test('rejects a broken mark and offers an explicit local recovery without replacing the original JSON',async({page})=>{
  const check=await start(page);
  await page.locator('#ai-process').selectOption('quality');
  const paste=page.locator('.ai-paste'),json=page.locator('#ai-paste-json');
  const apply=async body=>{
    if(!await json.isVisible())await paste.locator('summary').click();
    await json.fill(JSON.stringify(body));
    await page.locator('[data-apply-json]').click();
  };
  await apply(stages);
  await expect(page.locator(list)).toHaveCount(2);
  await page.locator(list).nth(1).click();
  const broken={edits:['beam #CA6565 box 0,28,0 40,7,24 | ink #AA1100 4,3']};
  await apply(broken);
  const rescue=page.locator('[data-recover-drawing]');
  await expect(rescue).toBeVisible();
  expect(await count(page)).toBe(0);
  await expect(page.locator('.ai-support-choices')).toContainText('Quitar ink 1 de beam');
  await rescue.click();
  await success(page);
  await expect(rescue).toHaveCount(0);
  expect(JSON.parse(await json.inputValue())).toEqual(broken);
  expect(await count(page)).toBeGreaterThan(0);
  await expect(page.locator('[data-resume-sketch]')).toBeVisible();
  await expect(page.locator('[data-paste-status]')).toContainText('Ajuste local');
  check();
});

test('charges only deliberate clicks and reports tokens from a rejected finish and a successful retry',async({page})=>{
  const posts=[],answers=[stages,{remove:['main']},finish];
  await start(page);
  await page.route('https://api.deepseek.com/chat/completions',async route=>{
    const req=route.request();
    if(req.method()!=='POST'||!answers.length)return route.abort();
    posts.push(req.postDataJSON());
    return route.fulfill({status:200,headers:{'Access-Control-Allow-Origin':'null'},json:{
      usage:{prompt_tokens:150,completion_tokens:250},
      choices:[{finish_reason:'stop',message:{content:JSON.stringify(answers.shift())}}]}});
  });
  const frame=page.frameLocator('.ai-key-slot iframe'),send=frame.locator('#send');
  await page.locator('#ai-process').selectOption('quality');
  await frame.locator('#key').fill('sk-retrovisor-fictitious-test-only');
  await clickKeyControl(page,send);
  await success(page);
  await page.locator(list).nth(1).click();
  await clickKeyControl(page,send);
  await expect(page.locator('.ai-progress')).toHaveAttribute('data-state','error');
  expect(await count(page)).toBe(0);
  await expect(page.locator('.ai-usage summary')).toContainText('800 tokens');
  await expect(page.locator('[data-sketch-send]')).toContainText('500 tokens de salida acumulados');
  expect(posts.length).toBe(2);
  await page.locator('#ai-brief').fill('Líneas doradas en el cobre');
  await clickKeyControl(page,send);
  await success(page);
  expect(posts).toHaveLength(3);
  expect(JSON.parse(posts[2].messages[1].content).request).toBe('Líneas doradas en el cobre');
  await expect(page.locator('.ai-usage summary')).toContainText('1.200 tokens');
  await expect(page.locator('.ai-usage summary')).toContainText('3 peticiones');
  await expect(page.locator('.ai-session-tokens')).toContainText('Acabado · 800 tokens en 2 respuestas');
});

test('a real length stop can be inspected without automatically applying or retrying partial geometry',async({page})=>{
  const posts=[];
  await start(page);
  await page.route('https://api.deepseek.com/chat/completions',async route=>{
    const req=route.request();
    if(req.method()!=='POST')return route.abort();
    posts.push(req.postDataJSON());
    const partial=JSON.stringify({name:'Test',draw:stages.sketches[1].draw}).slice(0,-2)+', "broken #AA';
    return route.fulfill({status:200,headers:{'Access-Control-Allow-Origin':'null'},json:{
      usage:{prompt_tokens:120,completion_tokens:1024},choices:[{finish_reason:'length',message:{
        content:partial,reasoning_content:'do not forward this text'}}]}});
  });
  const frame=page.frameLocator('.ai-key-slot iframe');
  await page.locator('#ai-output').selectOption('1024');
  await frame.locator('#key').fill('sk-retrovisor-fictitious-test-only');
  await clickKeyControl(page,frame.locator('#send'));
  const button=page.locator('[data-recover-prefix]');
  await expect(button).toContainText('2 trazos');
  expect(await count(page)).toBe(0);
  expect(posts).toHaveLength(1);
  const json=page.locator('#ai-paste-json');
  expect(await json.inputValue()).not.toMatch(/broken|do not forward/);
  await button.click();
  await success(page);
  expect(await count(page)).toBeGreaterThan(0);
  await expect(page.locator('[data-paste-status]')).toContainText('parcial');
  await expect(page.locator('.ai-session-tokens summary')).toContainText('1.144 tokens');
  await expect(page.locator('.ai-session-tokens')).toContainText('Simple · 1.144 tokens en 1 respuesta');
  expect(JSON.parse(await json.inputValue()).draw).toEqual(stages.sketches[1].draw);
  expect(posts).toHaveLength(1);
});

test('the board marks the most solid sketch only when it clearly leads, and never picks it',async({page})=>{
  const body=['base #27827A box 0,14,0 60,28,40','post #C96A32 path 0,26,0,14 6,50,4,10 0,70,10,4','arm* #C96A32 path 6,46,4,8 30,60,8,5 44,50,14,2'];
  const reply={sketches:[
    {name:'Lámpara con brazos',draw:body},
    {name:'Lámpara partida',draw:[...body.slice(0,2),'lost #FFBB33 ball 0,170,0 14,14,14','lost2 #FFBB33 ball 90,150,0 14,14,14']},
    {name:'Gema tapada',focus:['gem'],draw:[...body,'gem #FF3344 ball 0,14,-22 8,8,8']},
  ]};
  await start(page);
  await page.route('https://api.deepseek.com/chat/completions',route=>route.request().method()==='POST'?
    route.fulfill({status:200,headers:{'Access-Control-Allow-Origin':'null'},json:{usage:{prompt_tokens:10,completion_tokens:10},
      choices:[{finish_reason:'stop',message:{content:JSON.stringify(reply)}}]}}):route.abort());
  const frame=page.frameLocator('.ai-key-slot iframe');
  await page.locator('#ai-process').selectOption('quality');
  await frame.locator('#key').fill('sk-retrovisor-fictitious-test-only');
  await clickKeyControl(page,frame.locator('#send'));
  await success(page);
  await expect(page.locator(list)).toHaveCount(3);
  await expect(page.locator(list).filter({hasText:'Más sólido'})).toHaveCount(1);
  await expect(page.locator(list).first()).toContainText('Más sólido');
  await expect(page.locator(list+'[aria-pressed=true]')).toHaveCount(0);
  await page.locator(list).nth(1).click();
  await expect(page.locator('.ai-sketch-detail')).toContainText('suelta');
});
