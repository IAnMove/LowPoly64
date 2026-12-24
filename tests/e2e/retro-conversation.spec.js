import { test,expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { clickKeyControl,openDirect } from './helpers/retro-direct.js';
import { TEST_KEY, setModel } from './helpers/ai-settings.js';

const takes=JSON.parse(await readFile(new URL('../../src/data/psx/flash-shots.json',import.meta.url)));
const selected=(page,field,value)=>expect(page.locator('[data-'+field+'="'+value+'"]'))
  .toHaveAttribute('aria-pressed','true',{timeout:65000});
const controls='.ai-dialogue:not([hidden])';
const model=page=>page.evaluate(()=>{
  const s=window.__LOWPOLY64_STATE__;
  const pair=s.userObjects.children.find(g=>g.userData.retroDialogue);
  const clip=pair?.userData.animationClips?.[0];
  return {count:s.userObjects.children.length,cast:pair?.children.map(p=>p.name),
    seconds:clip?.duration,tracks:clip?.tracks.length,playing:s.animationPlaying,
    frame:[...s.camera.position.toArray(),...s.orbitControls.target.toArray(),s.camera.fov].map(v=>Math.round(v*1000)),
    bound:clip?.tracks.every(t=>!!pair.getObjectByProperty('uuid',t.name.split('.')[0]))};
});

test('one short request builds original equipment and a playable pair, then locally cuts and re-lights the scene',async({page})=>{
  const trial=takes.brigade;
  // Intercept the only POST and return a real recorded response. Never
  // provide a model key or depend on a particular model during CI.
  const check=await openDirect(page,'',JSON.parse(trial.raw));
  await selected(page,'geometry','workshop');
  const prompt=page.locator('#ai-brief');
  await prompt.fill(trial.brief);
  const box=page.frameLocator('.ai-key-slot iframe');
  await setModel(page,{key:TEST_KEY});
  await clickKeyControl(page,box.locator('#send'));
  await expect(page.locator(controls)).toBeVisible({timeout:80000});
  await selected(page,'look','psx');
  await selected(page,'scene-shot','duo');
  await expect(page.locator('[data-plan-source]')).toContainText('6 conjuntos reutilizables');
  const before=await model(page);
  expect(before).toMatchObject({cast:['Marina','Ramiro'],seconds:6,bound:true});
  expect(before.tracks).toBeGreaterThanOrEqual(10);
  const play=page.locator('[data-dialogue-play]');
  await play.click();
  await expect.poll(()=>page.evaluate(()=>window.__LOWPOLY64_STATE__.animationMixer?.time||0)).toBeGreaterThan(.1);
  await play.click();
  expect((await model(page)).playing).toBe(false);
  const screen=page.locator('[data-film-screen]');
  if(await screen.isVisible())await screen.selectOption('psx');
  for(const look of ['n64','dreamcast']){
    await page.locator('[data-look="'+look+'"]').click();
    await selected(page,'look',look);
    const next=await model(page);
    expect(next.frame).toEqual(before.frame);
    if(await screen.isVisible())await expect(screen).toHaveValue('psx');
    expect(next.cast).toEqual(before.cast);
    expect(next.bound).toBe(true);
  }
  for(const shot of ['first','second']){
    await page.locator('[data-scene-shot='+shot+']').click();
    await selected(page,'scene-shot',shot);
    const next=await model(page);
    expect(next.frame).not.toEqual(before.frame);
    expect(next.bound).toBe(true);
  }
  const glb=await page.evaluate(async()=>{
    const {exportGLBToBuffer}=await import('/src/modules/viewport/export.js');
    const {buffer}=await exportGLBToBuffer();
    const length=new DataView(buffer).getUint32(12,true);
    const doc=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,20,length)));
    return doc.animations.map(c=>[c.name,c.channels.length]);
  });
  expect(glb).toEqual([['Conversación',before.tracks]]);
  const body=check();
  expect(body.messages.at(-1).content).toContain(trial.brief);
  expect(body.messages[0].content).toContain('builds');
  expect(body.messages[0].content).not.toMatch(/bombero|Marina|breathing_pack|firefighter/);
});

test('a saved scene needs no key, can add or remove a conversation and cancel a local video on a phone',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  const check=await openDirect(page,'&trial=platform',undefined,controls);
  await expect(page.locator('.ai-outcome')).toContainText('tokens originales');
  await expect(page.locator('#ai-paste-json')).toHaveValue(takes.platform.raw);
  const toggle=page.locator('[data-dialogue-toggle]');
  await expect(toggle).toHaveText('Animar conversación');
  await toggle.click();
  await selected(page,'scene-shot','duo');
  expect((await model(page)).bound).toBe(true);
  await expect(page.locator(controls)).toBeVisible();
  expect(await page.locator(controls).evaluate(n=>n.scrollWidth<=n.clientWidth+1)).toBe(true);
  const formats=page.locator('[data-film-format]');
  if(await formats.isVisible()){
    await formats.selectOption('portrait');
    await page.locator('[data-film-screen]').selectOption('n64');
    const downloads=[];
    page.on('download',d=>downloads.push(d));
    const film=page.locator('[data-dialogue-save]');
    await film.click();
    await expect(film).toHaveText('Cancelar vídeo');
    await film.click();
    await expect(film).toHaveText('Grabar vídeo',{timeout:30000});
    await expect(page.locator('[data-dialogue-note]')).toContainText('cancelada');
    expect(downloads).toEqual([]);
  }
  await toggle.click();
  await expect(toggle).toHaveText('Animar conversación',{timeout:55000});
  await expect(page.locator('[data-scene-shot=duo]')).toBeHidden();
  expect((await model(page)).cast).toBeUndefined();
  check();
});

test('a local script survives plan download, import, editing and playback without network or private audio',async({page})=>{
  const check=await openDirect(page,'&trial=watch',undefined,controls);
  const open=async()=>{
    const script=page.locator('.ai-film-script');
    if(!await script.evaluate(el=>el.open))await script.locator('summary').click();
  };
  await open();
  const a=page.locator('[data-subtitle="0"]'),b=page.locator('[data-subtitle="1"]');
  await expect(a).toHaveValue(JSON.parse(takes.watch.raw).dialogue.lines[0]);
  await a.fill('Relevo en el puente.');
  await b.fill('');
  await expect(page.locator('[data-dialogue-save]')).toBeDisabled();
  await expect(page.locator('[data-film-plan]')).toBeDisabled();
  await page.locator('[data-script-apply]').click();
  await expect(page.locator('[data-dialogue-note]')).toContainText('dos frases');
  await b.fill('Voy para allá.');
  await page.locator('[data-duration]').fill('4.5');
  await page.locator('[data-script-apply]').click();
  await expect(page.locator('[data-dialogue-time]')).toContainText('4.5 s',{timeout:45000});
  const [quick]=await Promise.all([
    page.waitForEvent('download',{timeout:46000}),
    page.locator('[data-film-plan]').click({timeout:15000}),
  ]);
  const fromFilm=await readFile(await quick.path());
  for(const name of ['.ai-plan','.ai-plan .ai-source']){
    const details=page.locator(name);
    if(!await details.evaluate(el=>el.open))await details.locator(':scope > summary').click({timeout:15000});
  }
  await expect(page.locator('[data-save-plan]')).toBeVisible();
  const [download]=await Promise.all([
    page.waitForEvent('download',{timeout:46000}),
    page.locator('[data-save-plan]').click({timeout:15000}),
  ]);
  const data=await readFile(await download.path());
  const plan=JSON.parse(data);
  expect(JSON.parse(fromFilm)).toEqual(plan);
  expect(plan.args.dialogue).toEqual({actors:[0,1],seconds:4.5,lines:['Relevo en el puente.','Voy para allá.']});
  expect(data.toString('utf8')).not.toMatch(/base64|data:audio|blob:|file:\/\//);
  await page.locator('[data-dialogue-toggle]').click();
  await expect(page.locator('[data-dialogue-play]')).toBeHidden({timeout:40000});
  await page.locator('[data-local-plan]').setInputFiles({name:'turnos.json',mimeType:'application/json',buffer:data});
  await expect(page.locator('[data-dialogue-play]')).toBeVisible({timeout:55000});
  await open();
  await expect(b).toHaveValue('Voy para allá.');
  await page.locator('[data-dialogue-play]').click();
  await expect(page.locator('[data-film-caption]')).toHaveText(/Relevo en el puente|Voy para allá/);
  await page.locator('[data-dialogue-play]').click();
  await expect(page.locator('[data-film-caption]')).toBeHidden();
  check();
});
