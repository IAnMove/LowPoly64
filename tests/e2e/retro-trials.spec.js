import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { limitSoftwareRendering } from './helpers/scene-rendering.js';
import { spanish } from './helpers/spanish.js';

test.use(spanish);

const trials=JSON.parse(readFileSync(new URL('../../src/data/psx/flash-trials.json',import.meta.url)));
for(const [id,entry] of Object.entries(trials)){
  test(id+' replays the accepted Flash input with its original receipt and no inference',async({page})=>{
    test.setTimeout(180000);
    const errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    await page.route('**/assistant/scene',route=>{errors.push('Unexpected model request');return route.abort();});
    await limitSoftwareRendering(page);
    await page.goto('/?studio=ai&demo='+id,{waitUntil:'domcontentloaded'});
    const panel=page.locator('.ai-plan'),swing=panel.locator('.ai-swing');
    const play=swing.getByRole('button',{name:'Probar giro'});
    await expect(play).toBeVisible({timeout:95000});
    await expect(page.locator('.ai-current')).toContainText('Reproducción local');
    await expect(page.locator('.ai-usage summary')).toContainText('Sesión original');
    await expect(page.locator('.ai-usage summary')).toContainText(entry.usage.total.toLocaleString('es-ES'));
    await expect(page.locator('.ai-outcome')).toContainText(entry.prompt);
    await expect(swing.locator('[name=motion]')).toHaveValue('turn');
    const original=JSON.parse(await panel.getByLabel('Plano en JSON').inputValue());
    expect(original).toEqual(entry.plan.args);
    await play.click();
    const angle=await page.evaluate(({pivot,seconds})=>{
      const mixer=window.__LOWPOLY64_STATE__.animationMixer;
      const assembly=mixer.getRoot().getObjectByName(pivot);
      mixer.setTime(0);
      const q=assembly.quaternion.clone();
      mixer.setTime(seconds*.5);
      return q.angleTo(assembly.quaternion);
    },entry.plan.args.swing);
    expect(angle).toBeCloseTo(Math.PI,3);
    await swing.getByRole('button',{name:'Detener giro'}).click();
    if(id==='flash-alfarera'){
      const members=swing.locator('.ai-turn-members');
      await members.locator('summary').click();
      await members.getByLabel(/Cilindro 1/).uncheck();
      await members.getByLabel(/Cilindro 2/).uncheck();
      await expect(members.locator('summary')).toContainText('3 de 5');
      const changed=structuredClone(original);
      changed.items[4].fixed=changed.items[5].fixed=true;
      expect(JSON.parse(await panel.getByLabel('Plano en JSON').inputValue())).toEqual(changed);
      await panel.getByRole('button',{name:'Aplicar en local'}).click();
      await expect(play).toBeVisible({timeout:75000});
      const proof=await page.evaluate(async()=>{
        const {serializeScene,deserializeScene}=await import('/src/modules/viewport/persistence.js');
        const {exportGroupBuffer}=await import('/src/modules/agent/glb-artifact.js');
        const {parseGlbGroup}=await import('/src/modules/viewport/native-gltf.js');
        const {playAnimation,stopAnimation}=await import('/src/modules/animation/animation.js');
        const state=window.__LOWPOLY64_STATE__;
        await deserializeScene(JSON.parse(JSON.stringify(serializeScene())));
        const native=state.userObjects.children.find(g=>g.getObjectByName('jarron'));
        const exported=await parseGlbGroup(await exportGroupBuffer(state.userObjects));
        return [native,exported].map(group=>{
          playAnimation(group);
          const wheel=group.getObjectByName('torno');
          const mount=wheel.parent.children.find(child=>child!==wheel);
          const nodes=[group.getObjectByName('jarron'),wheel.children[0],...mount.children];
          const pose=n=>n.getWorldQuaternion(n.quaternion.clone());
          state.animationMixer.setTime(0);
          const start=nodes.map(pose);
          state.animationMixer.setTime(3.5);
          const changes=nodes.map((n,i)=>start[i].angleTo(pose(n)));
          stopAnimation();
          return changes;
        });
      });
      for(const turns of proof){
        expect(turns).toHaveLength(4);
        expect(turns[0]).toBeCloseTo(Math.PI,3);
        expect(turns[1]).toBeCloseTo(Math.PI,3);
        expect(turns[2]).toBeCloseTo(0,4);
        expect(turns[3]).toBeCloseTo(0,4);
      }
    }
    if(id==='flash-mecanico'){
      const fits=panel.locator('.ai-fits');
      await expect(fits).toBeVisible();
      await fits.locator('summary').click();
      await expect(fits.getByText('Sobre la mesa',{exact:false})).toHaveCount(4);
      await expect(fits).toContainText('Desplazamiento de 2 cm.');
      await panel.getByRole('button',{name:'Ver con ajustes'}).click();
      await expect(panel.locator('[name=snap]')).toHaveValue('true');
      await expect(panel.locator('[role=status]')).toContainText('Aplicado sin llamar a Flash');
      await expect(play).toBeVisible();
    }
    if(id==='flash-molino'){
      await swing.getByRole('button',{name:'Enfocar giro'}).click();
      await expect(panel.locator('[role=status]')).toContainText('Cámara centrada en el giro');
    }
    expect(errors).toEqual([]);
  });
}
