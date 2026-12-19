import { readFile,writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import JSZip from 'jszip';
import { makePoster } from './poster.mjs';
import { bundle,launch } from './browser.mjs';
import { digest,expectedAssignment } from './request.mjs';
import { checkReceipt } from './series.mjs';
import { suite } from '../../src/modules/agent/benchmark.js';

const here=fileURLToPath(new URL('.',import.meta.url));
const root=fileURLToPath(new URL('../..',import.meta.url));
const formatted=data=>JSON.stringify(data,null,2)+'\n';

async function standalone(data,font) {
  const script=await bundle('viewer');
  if(/<\/script/i.test(script))throw Error('Script de visor no apto para insertar.');
  const hash=createHash('sha256').update(script.replace(/\r\n?/g,'\n')).digest('base64');
  const css=await readFile(join(here,'style.css'),'utf8');
  const license=(await readFile(join(root,'node_modules/three/LICENSE'),'utf8'))+'\n'+
    (await readFile(join(root,'public/press-start-2p-OFL.txt'),'utf8'));
  return (await readFile(join(here,'index.html'),'utf8'))
    .replace('__HASH__',hash)
    .replace('/* STYLE */',()=>css)
    .replace('/* FONT */',()=>font)
    .replace('/* JS */',()=>script)
    .replace('<!-- LICENSE -->',()=> '<!--\n'+license+'\n-->')
    .replace('/* DATA */',()=>JSON.stringify(data).replaceAll('<','\\u003c'));
}

export async function publish(data,dir) {
  const zip=new JSZip();
  const copy=structuredClone(data);
  const font=(await readFile(join(root,'src/assets/fonts/press-start-2p.woff2'))).toString('base64');
  zip.file('results.json',formatted(data));
  for (const [index,entry]of copy.groups.entries()) {
    if(entry.folder!=='serie-'+(index+1)) throw Error('Carpeta de resultados incorrecta.');
    const section=zip.folder(entry.folder);
    const read=file=>readFile(join(dir,entry.folder,file));
    section.file('requests.json',await read('requests.json'));
    section.file('results.json',await read('results.json'));
    for(const row of entry.rows) {
      const id=row.item.id;
      const item=suite(entry.side,true,data.version).find(c=>c.id===id);
      if(!item) throw Error('Reto desconocido.');
      const job=entry.correction?{id,payload:row.payload,hash:digest(JSON.stringify(row.payload))}:
        {id,...expectedAssignment(item,entry.effort,row.result.hash,entry.guide,entry.maxTokens)};
      row.payload=job.payload;
      const answer=checkReceipt(row.result,job);
      if(answer.content)section.file(id+'.txt',answer.content);
      if(entry.correction) {
        try {section.file(id+'.combinado.json',await read(id+'.combinado.json'));}
        catch(e){if(e.code!=='ENOENT')throw e;}
      }
      if(!row.stats)continue;
      const glb=await read(id+'.glb'),image=await read(id+'.jpg');
      if(digest(glb)!==row.stats.sha256||digest(image)!==row.stats.image)throw Error('El render ha cambiado.');
      const json=await read(id+'.json');
      row.glb=glb.toString('base64');
      row.editable=JSON.parse(json);
      row.poster='data:image/jpeg;base64,'+image.toString('base64');
      section.file(id+'.glb',glb);
      section.file(id+'.jpg',image);
      section.file(id+'.json',json);
      if(!row.set)section.file(id+'.taller.txt',await read(id+'.taller.txt'));
    }
  }
  const viewer=await standalone(copy,font);
  await writeFile(join(dir,'Retrovisor-Benchmark.html'),viewer);
  const browser=await launch();
  try {
    for (const [name,extra]of [['Comparativa.jpg',false],['Extras.jpg',true]]) {
      const image=await makePoster(browser.context,copy,font,extra);
      if(!image)continue;
      await writeFile(join(dir,name),image);
      zip.file(name,image);
    }
  } finally {await browser.close();}
  zip.file('LEEME.txt',[
    'RETROVISOR / '+data.version.toUpperCase(),
    'Cada carpeta corresponde a una configuración. El informe compara los retos comunes de los modelos.',
    ...data.groups.map(g=>g.folder+'   '+g.model+'   '+g.effort+'   '+g.maxTokens+' tokens máx.'),
    '',
    'Los TXT sin sufijo contienen exactamente el texto devuelto por el modelo, aunque tenga errores.',
    'Cuando hay una segunda vuelta, el TXT es la respuesta con cambios. El archivo combinado.json conserva el programa modificado por el modelo antes de validarlo.',
    'Los archivos .taller.txt son programas editables tras pasar por Retrovisor. Los JSON son diseños de objeto o planos de escena y retrato.',
    'Las capturas usan la cámara y la iluminación de Retrovisor. Un GLB en otro visor puede cambiar de aspecto. Los fondos del cielo no son mallas.',
    'Consulta results.json para ver las correcciones y las propuestas asistidas. requests.json contiene las instrucciones enviadas y las huellas SHA-256.',
    'Un render asistido documenta una opción del editor. No suma un acierto automático.',
    '',
  ].join('\n'));
  // Keep the downloadable asset pack separate from the self-contained HTML
  // so GLB textures are not packed twice.
  const bytes=await zip.generateAsync({type:'nodebuffer',compression:'DEFLATE',compressionOptions:{level:5}});
  const check=await JSZip.loadAsync(bytes,{checkCRC32:true});
  if(!check.file('results.json'))throw Error('Archivo ZIP incompleto.');
  await writeFile(join(dir,'Retrovisor-Planos.zip'),bytes);
  console.log(join(dir,'Retrovisor-Benchmark.html'),Math.round(viewer.length/1048576)+' MiB');
  console.log(join(dir,'Retrovisor-Planos.zip'),Math.round(bytes.length/1048576)+' MiB');
}
