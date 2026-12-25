import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { limitSoftwareRendering } from './helpers/scene-rendering.js';
import { spanish } from './helpers/spanish.js';

test.use(spanish);

const trials=JSON.parse(readFileSync(new URL('../../src/data/psx/flash-motion.json',import.meta.url)));
for(const [id,entry] of Object.entries(trials)){
  test(id+' replays Flash motion in a clean editor and keeps it editable without any model calls',async({page})=>{
    test.setTimeout(300000);
    const errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    await page.route('**/assistant/scene',route=>{errors.push('Unexpected model request');return route.abort();});
    await limitSoftwareRendering(page);
    await page.goto('/?studio=ai&demo='+id,{waitUntil:'domcontentloaded'});
    const panel=page.locator('.ai-plan'),swing=panel.locator('.ai-swing');
    const play=swing.getByRole('button',{name:'Probar movimiento'});
    const {slide}=entry.plan.args;
    await expect(play).toBeVisible({timeout:135000});
    await expect(page.locator('.ai-current')).toContainText('Reproducción local');
    await expect(page.locator('.ai-usage summary')).toContainText('Sesión original');
    await expect(page.locator('.ai-usage summary')).toContainText(entry.usage.total.toLocaleString('es-ES'));
    await expect(page.locator('.ai-outcome')).toContainText(entry.prompt);
    await expect(swing.locator('[name=motion]')).toHaveValue('slide');
    await expect(swing.locator('[name=pivot]')).toHaveValue(slide.part);
    await expect(swing.locator('[name=axis]')).toBeHidden();
    await expect(swing.locator('[name=degrees]')).toBeHidden();
    for(const [index,name] of ['dx','dy','dz'].entries())
      await expect(swing.locator('[name='+name+']')).toHaveValue(String(slide.by[index]));
    const original=JSON.parse(await panel.getByLabel('Plano en JSON').inputValue());
    expect(original).toEqual(entry.plan.args);
    await play.click();
    const travel=await page.evaluate(async()=>{
      const state=window.__LOWPOLY64_STATE__,mixer=state.animationMixer,group=mixer.getRoot();
      const {slideTrack}=await import('/src/modules/retro/slide-camera.js');
      const {node}=slideTrack(group);
      const at=()=>node.getWorldPosition(node.position.clone());
      const duration=group.userData.animationClips[0].duration;
      mixer.setTime(0);
      const rest=at();
      mixer.setTime(duration*.5);
      const shift=at().sub(rest).toArray();
      mixer.setTime(duration);
      return {duration,shift,error:at().distanceTo(rest)};
    });
    expect(travel.duration).toBeCloseTo(slide.seconds,4);
    expect(travel.error).toBeLessThan(.0001);
    slide.by.forEach((v,i)=>expect(travel.shift[i]).toBeCloseTo(v,4));
    await swing.getByRole('button',{name:'Enfocar recorrido'}).click();
    await expect(panel.locator('[role=status]')).toContainText('Cámara centrada en el recorrido');
    const contents=swing.getByRole('button',{name:'Ver contenido'});
    if(id==='flash-mercado'){
      await contents.click();
      await expect(panel.locator('[role=status]')).toContainText('Vista del interior');
      const angle=await page.evaluate(()=>{
        const s=window.__LOWPOLY64_STATE__;
        return s.camera.position.clone().sub(s.orbitControls.target).normalize().y;
      });
      expect(angle).toBeGreaterThan(.9);
    }else await expect(contents).toBeHidden();
    await swing.getByRole('button',{name:'Detener movimiento'}).click();
    if(id==='flash-vitrina'){
      // Reapply an edited movement, save/open in the editor, then reimport
      // the GLB with an independent animation mixer and measure the stroke.
      await swing.locator('[name=dy]').fill('-.62');
      await swing.locator('[name=dy]').press('Tab');
      await expect(play).toBeHidden();
      await panel.getByRole('button',{name:'Aplicar en local'}).click();
      await expect(play).toBeVisible({timeout:55000});
      const stats=await page.evaluate(async()=>{
        const {serializeScene,deserializeScene}=await import('/src/modules/viewport/persistence.js');
        const {exportGroupBuffer}=await import('/src/modules/agent/glb-artifact.js');
        const {parseGlbGroup}=await import('/src/modules/viewport/native-gltf.js');
        const {playAnimation,stopAnimation}=await import('/src/modules/animation/animation.js');
        const s=window.__LOWPOLY64_STATE__;
        await deserializeScene(JSON.parse(JSON.stringify(serializeScene())));
        const root=s.userObjects,opened=root.children.find(g=>g.userData.animationClips?.length);
        const loaded=await parseGlbGroup(await exportGroupBuffer(root));
        return [opened,loaded].map(group=>{
          playAnimation(group);
          const duration=group.userData.animationClips[0].duration;
          const part=group.getObjectByName('shutter');
          const y=()=>part.getWorldPosition(part.position.clone()).y;
          s.animationMixer.setTime(0);
          const initial=y();
          s.animationMixer.setTime(duration*.5);
          const moved=y()-initial;
          stopAnimation();
          return {duration,moved};
        });
      });
      for(const row of stats){
        expect(row.duration).toBeCloseTo(slide.seconds,4);
        expect(row.moved).toBeCloseTo(-.62,4);
      }
    }
    expect(errors).toEqual([]);
  });
}
