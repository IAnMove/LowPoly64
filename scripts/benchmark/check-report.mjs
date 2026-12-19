// Offline smoke test with local screenshots for a locally generated benchmark. Chrome
// never needs a provider account, network access or the original workspace.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { launch } from './browser.mjs';
import { root, runName } from './series.mjs';
import { digest } from './request.mjs';

async function main() {
  const name=runName(process.argv[2]);
  const dir=join(root,name);
  const data=JSON.parse(await readFile(join(dir,'results.json'),'utf8'));
  const browser=await launch();
  let errors=0,network=0,viewed=0,downloads=0,choices=0;
  try {
    const page=await browser.context.newPage();
    page.setDefaultTimeout(45000);
    page.on('request',req=>{ if(/^https?:/i.test(req.url()))network++; });
    page.on('pageerror',()=>errors++);
    page.on('console',msg=>{
      if(msg.type()==='error'||/Shader Error|WebGL: INVALID|Framebuffer is incomplete/.test(msg.text()))errors++;
    });
    const screen=async(label,width,height)=>{
      await page.setViewportSize({width,height});
      await page.evaluate(async()=>{
        await document.fonts.ready;
        await Promise.all([...document.images].map(img=>img.decode()));
      });
      const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1);
      assert.equal(overflow,false,'Hay desbordamiento en '+label);
      if(label)await page.screenshot({path:join(dir,'control-'+label+'.png'),fullPage:true});
    };
    await page.goto(pathToFileURL(join(dir,'Retrovisor-Benchmark.html')).href,{timeout:120000});
    const nav=page.locator('#rounds button'),modal=page.locator('#viewer');
    await nav.first().waitFor();
    assert.equal(await page.textContent('#version'),data.version.toUpperCase());
    await screen('movil',390,844);
    await screen('escritorio',1366,866);
    const total=await nav.count();
    assert.ok(total>0);
    for(let i=0;i<total;i++) {
      await nav.nth(i).click();
      assert.equal(await nav.nth(i).getAttribute('aria-current'),'step');
      assert.equal(await page.locator('#pair .card').count(),2);
      assert.equal(await page.locator('#pair .meta button').count(),0);
      if(await page.isVisible('#choices')){
        await page.keyboard.press(choices%2?'b':'a');
        assert.equal(await page.locator('#choices [aria-pressed=true]').count(),1);
        if(!choices) {
          await page.keyboard.press('a');
          assert.equal(await page.locator('#choices [aria-pressed=true]').count(),0);
          await page.keyboard.press('a');
          await page.locator('#rubric summary').click();
          const marks=page.locator('#ratings select');
          assert.equal(await marks.count(),6);
          await marks.first().selectOption('yes');
          await marks.nth(1).selectOption('no');
          await page.locator('#rubric summary').click();
        }
        choices++;
      }
      const buttons=page.locator('.scene button');
      for(let j=0;j<await buttons.count();j++) {
        await buttons.nth(j).click();
        await modal.waitFor();
        await modal.locator('.loading[hidden]').waitFor({state:'attached'});
        const canvas=modal.locator('canvas:visible');
        assert.equal(await canvas.count(),1);
        assert.ok(await canvas.evaluate(c=>c.width>1&&c.height>1));
        if(await page.isVisible('#front')){
          await page.click('#front');
          await page.click('#profile');
          assert.equal(await page.textContent('#center'),'Tres cuartos');
        }
        await page.click('#center');
        if(await page.isVisible('#play')){
          await page.click('#play');
          assert.equal(await page.textContent('#play'),'Reproducir');
          await page.click('#play');
        }
        await page.keyboard.press('Escape');
        await modal.waitFor({state:'hidden'});
        viewed++;
      }
    }
    await page.click('#ranking');
    await page.click('#detailsBody .solid');
    const config=data.groups.filter(g=>!g.correction);
    const summary=page.locator('#detailsBody table').filter({hasText:'Automáticos'});
    assert.equal(await summary.locator('tbody tr').count(),config.length);
    if(choices) {
      const waiting=page.waitForEvent('download');
      await page.getByRole('button',{name:'Descargar mis votos'}).click();
      const file=await waiting;
      const ballot=JSON.parse(await readFile(await file.path(),'utf8'));
      await file.delete();
      assert.equal(ballot.results.length,choices);
      if(data.version==='rv-02') {
        assert.equal(ballot.diagnostics.length,2);
        for(const [index,analysis] of ballot.diagnostics.entries()){
          assert.equal(analysis.model,data.groups[index].model);
          assert.equal(analysis.profiles.reduce((sum,p)=>sum+p.built,0),data.groups[index].stats.built);
        }
      }
      const first=ballot.results[0];
      const picked=first.models.find(m=>m.side===first.chosenSide);
      if(data.groups[0].maxTokens!==undefined) {
        for(const entry of ballot.results) for(const m of entry.models)
          assert.equal(m.maxTokens,data.groups[0].maxTokens);
      }
      assert.equal(picked.shownAs,'A');
      assert.equal(picked.criteria[0].value,'yes');
      assert.equal(picked.criteria[1].value,null);
      assert.equal(first.models.find(m=>m.shownAs==='B').criteria[0].value,'no');
      downloads++;
    }
    await page.locator('#detailsBody tbody button').first().click();
    assert.ok(await page.locator('#detailsBody summary').count());
    await page.keyboard.press('Escape');
    await nav.first().click();
    assert.equal(await page.locator('#choices button').count(),0);
    if(await page.isVisible('#pairing')){
      const variants=page.locator('#pairing option');
      for(let i=1;i<await variants.count();i++){
        await page.selectOption('#pairing',String(i));
        assert.equal(await page.textContent('#label'),'Comparación sin voto');
        assert.equal(await page.locator('#pair .picked').count(),0);
        assert.equal(await page.locator('#pair .card').count(),2);
        await screen(null,375,812);
      }
      await page.selectOption('#pairing','0');
    }
    await screen('datos',375,812);
    const tops=await page.locator('.scene').evaluateAll(nodes=>nodes.map(node=>node.getBoundingClientRect().top));
    assert.ok(Math.abs(tops[0]-tops[1])<2,'Las capturas no están alineadas en móvil.');
    await screen(null,1366,866);
    const verify=async(label,check)=>{
      const button=page.getByRole('button',{name:label,exact:true}).first();
      if(!await button.count())return;
      const waiting=page.waitForEvent('download');
      await button.click();
      const file=await waiting;
      const bytes=await readFile(await file.path());
      const [,number,id]=/^serie-(\d+)-([a-z0-9_]+)(?:-con-ayuda)?\.[a-z]+$/.exec(file.suggestedFilename());
      const row=data.groups[Number(number)-1]?.rows.find(r=>r.item.id===id);
      assert.ok(row&&check(bytes,row),'La descarga no coincide con su huella.');
      await file.delete();
      downloads++;
    };
    for(let i=0;i<total;i++){
      await nav.nth(i).click();
      await verify('GLB ↓',(bytes,r)=>digest(bytes)===r.stats.sha256);
      await verify('Original ↓',(bytes,r)=>digest(bytes)===r.result.contentHash);
      await verify('Plano ↓',bytes=>typeof JSON.parse(bytes)==='object');
    }
    await page.click('#reveal');
    assert.equal(await page.locator('#rounds i.active').count(),0);
    assert.equal(await page.locator('#ratings select[data-value=yes]').count(),0);
    assert.equal(network,0,'Se intentó hacer una solicitud externa.');
    assert.equal(errors,0,'Hay errores de JavaScript, CSP o WebGL.');
    console.log(name,total,'rondas,',choices,'votos,',viewed,'visores y',downloads,'descargas verificadas. Sin red.');
  } finally {await browser.close();}
}
main().catch(e=>{console.error(String(e.message).slice(0,240));process.exitCode=1;});
