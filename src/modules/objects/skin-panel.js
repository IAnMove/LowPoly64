import './skin-panel.css';
import { getLang } from '../shared/i18n.js';
import { speakEnglish } from '../shared/english.js';
import { buildObject } from './object-preview.js';
import { askModel, modelError, modelLine, modelReady, openModelSettings } from '../ask/model.js';
import { figureGuide } from './figure-plan.js';
import { modelTriangles } from './glb-triangles.js';
import { rememberCharacter } from './skin-character.js';
import { runSkin } from './skin-run.js';
import { skinView } from './skin-view.js';
import { MAX_GLB_BYTES, parseGlbGroup } from '../viewport/native-gltf.js';

const structure=r=>JSON.stringify([r.parts,r.modules]);
// The skeleton of a design built here. Colours and finish may change later.
let skeleton,figureText='',figureBrief='';

const names={idle:['Reposo','Idle'],walk:['Caminar','Walk'],run:['Correr','Run'],jump:['Saltar','Jump'],wave:['Saludar','Wave'],attack:['Atacar','Attack'],fall:['Caer','Fall'],talk:['Hablar','Talk'],cheer:['Celebrar','Cheer'],hit:['Recibir golpe','Take a hit'],dance:['Bailar','Dance']};
const example=['name Zorro cartero','trunk #1F5563 38x32x26 belly #E8D9B5','head #C8552C 34x40x34 snout 10x15 #E8D9B5','legs #274A57 24x11 foot #3B2418','arms #1F5563 30x9 down hand #C8552C','armL carry','ears #C8552C 20x14 point','tail #C8552C 46x13 up tip #F4F0E4','eyes #F4F0E4 10 pupil #2E6E4B','nose #2A1A1F 5','mouth #5A2028 8 smile','collar #E8D9B5 4','belt #5A3A22 5 buckle #D9B24A','+ gorra #1F5563 Y @headTop+0-7+0,36,32 @headTop+0+3+0,30,26','+ carta #F4EFE2 box @handL+0+6+5 20,13,2','say ¡Correo urgente! Traigo una carta para ti.'].join('\n');

// Accepts the JSON a model returns, with or without a fence, or plain lines.
export function readFigure(text){
  const body=text.replace(/^\s*```\w*\s*|\s*```\s*$/g,'').trim(),start=body.indexOf('{');
  if(start>=0&&/"figure"\s*:/.test(body)){
    try{return {figure:JSON.parse(body.slice(start,body.lastIndexOf('}')+1)).figure};}
    // A list cut short or with a stray comma still has its complete lines.
    catch{return {figure:[...body.slice(start).matchAll(/"((?:[^"\\\n]|\\.)*)"/g)].map(m=>m[1].replace(/\\(.)/g,'$1')).filter(l=>l!=='figure')};}
  }
  return {figure:body.split('\n').map(l=>l.trim()).filter(Boolean)};
}

// An image model returns an opaque picture. Keep the guide's silhouette and
// drop the flat background that it paints around the figure.
export function maskPainted(data,guide,size){
  const corner=[0,1,2].map(a=>[0,size-1,size*(size-1),size*size-1].reduce((s,i)=>s+data[i*4+a],0)/4);
  for(let i=0;i<size*size;i++){
    const flat=Math.hypot(...corner.map((v,a)=>v-data[i*4+a]))<26;
    if(!guide[i*4+3]||flat&&data[i*4+3]===255&&Math.hypot(...[0,1,2].map(a=>guide[i*4+a]-data[i*4+a]))>60)data[i*4+3]=0;
  }
  return data;
}

export function openSkinPanel({recipe,onDesign}={}){
  if(document.getElementById('skin-studio'))return;
  const es=getLang()==='es',lang=(a,b)=>es?a:b,dialog=document.createElement('dialog');
  dialog.id='skin-studio';dialog.setAttribute('aria-labelledby','skin-studio-title');
  dialog.innerHTML=`<header><h2 id="skin-studio-title">${lang('Fundir y animar','Fuse and animate')}</h2><button data-close aria-label="${lang('Cerrar','Close')}">✕</button></header>
  <div class="sk-body"><section class="sk-stage">
    <div class="sk-names"><span data-before></span><span>${lang('Después · una sola piel','After · one skin')}</span></div>
    <canvas data-pair aria-label="${lang('Comparación antes y después','Before and after comparison')}"></canvas>
    <div class="sk-row" data-moves></div><p data-facts></p><p data-status role="status"></p>
  </section><section class="sk-tools">
    <div class="sk-row" role="group" aria-label="${lang('Consola','Console')}"><button data-look="psx" aria-pressed="false">PSX</button><button data-look="ps2" aria-pressed="true">PS2</button><button data-look="ps3" aria-pressed="false">PS3</button></div>
    <div class="sk-row"><button data-main data-insert disabled>＋ ${lang('Añadir a la escena','Add to scene')}</button><button data-file disabled>↓ GLB</button></div>
    <details data-figure><summary>${lang('Crear un personaje','Create a character')}</summary>
      <label>${lang('Descríbelo en una frase','Describe it in one sentence')}<input data-brief maxlength="300" autocomplete="off" placeholder="${lang('un tigre karateka','a karate tiger')}"></label>
      <div class="sk-row"><button data-main data-create disabled>${lang('Crear','Create')}</button><button data-guide>${lang('Copiar prompt','Copy prompt')}</button></div>
      <p data-link></p>
      <p>${lang('El modelo responde con una línea por masa, extremidad o rasgo. Pega aquí su respuesta o cámbiala a mano.','The model replies with one line per mass, limb or feature. Paste its reply here or change it by hand.')}</p>
      <textarea spellcheck="false" maxlength="12000" aria-label="${lang('Plan de la figura','Figure plan')}"></textarea>
      <div class="sk-row"><button data-build>${lang('Construir y animar','Build and animate')}</button></div>
    </details>
    <details data-paint><summary>${lang('Pintar con un modelo de imagen','Paint with an image model')}</summary>
      <p>${lang('Descarga las dos vistas, pide que las pinten sin mover la silueta y tráelas de vuelta.','Download both views, have them painted without moving the silhouette, and bring them back.')}</p>
      <div class="sk-row"><button data-sheet="front" disabled>↓ ${lang('Frente','Front')}</button><button data-sheet="back" disabled>↓ ${lang('Espalda','Back')}</button></div>
      <div class="sk-row"><label class="sk-file">${lang('Cargar frente','Load front')}<input type="file" accept="image/*" data-painted="front"></label><label class="sk-file">${lang('Cargar espalda','Load back')}<input type="file" accept="image/*" data-painted="back"></label><button data-unpaint disabled>${lang('Quitar pintura','Remove paint')}</button></div>
    </details>
    <details data-import><summary>${lang('Traer un modelo 3D de otra IA','Bring a 3D model from another AI')}</summary>
      <p>${lang('Reduce cualquier GLB a triángulos y textura de consola. No le añade esqueleto.','Reduces any GLB to console triangles and texture. It adds no skeleton.')}</p>
      <label class="sk-file">${lang('Elegir GLB','Choose GLB')}<input type="file" accept=".glb" data-model></label>
    </details>
  </section></div>`;
  const find=s=>dialog.querySelector(s),all=s=>[...dialog.querySelectorAll(s)],status=find('[data-status]');
  speakEnglish(dialog);document.body.append(dialog);dialog.showModal();
  const view=skinView(find('[data-pair]'));
  let look='ps2',source=recipe?{kind:'skin',design:recipe,joints:skeleton?.parts===structure(recipe)?skeleton.joints:undefined}:undefined;
  let done,paint={},turn=0,move='idle',notes=[];
  const issue=r=>r.issues?.some(i=>i.code==='NOTHING_TO_SKIN')
    ?lang('Este objeto es rígido y no tiene partes que doblar. Aquí puedes crear un personaje describiéndolo.','This object is rigid and has no parts that bend. You can create a character here by describing it.')
    :r.issues?.map(i=>i.suggestion||i.message).filter(Boolean).join(' ')||lang('No se pudo construir.','It could not be built.');
  const buttons=()=>{
    all('[data-insert],[data-file]').forEach(b=>{b.disabled=!done;});
    all('[data-sheet]').forEach(b=>{b.disabled=!done?.sheet;});
    find('[data-unpaint]').disabled=!Object.keys(paint).length;
    all('[data-painted]').forEach(b=>{b.disabled=!done?.sheet;});
  };
  const showBefore=group=>{view.reframe();view.show(0,group);};
  let shown;
  async function build(){
    if(!source)return;
    const mine=++turn,{kind}=source;
    done=undefined;buttons();find('[data-facts]').textContent='';status.textContent=lang('Construyendo…','Building…');
    try{
      const input=kind==='mesh'?source.mesh:kind==='figure'?source.input:source.design;
      const options=kind==='mesh'?{look}:{look,joints:source.joints,...(Object.keys(paint).length?{paint}:{})};
      const result=await runSkin({kind,input,options});
      if(mine!==turn||!dialog.open)return;
      if(!result.ok)throw Error(issue(result));
      if(kind==='figure'){
        source={kind:'skin',design:result.design,joints:result.joints};
        skeleton={parts:structure(result.design),joints:result.joints};
        find('[data-before]').textContent=lang('Antes · piezas','Before · pieces');
        showBefore(buildObject(result.design));onDesign?.(result.design);
      }
      const buffer=result.bytes.buffer.slice(result.bytes.byteOffset,result.bytes.byteOffset+result.bytes.byteLength);
      const group=await parseGlbGroup(buffer.slice(0),'skin.glb');
      if(mine!==turn||!dialog.open)return;
      const clips=group.userData.animationClips??[],s=result.stats;
      done={...result,buffer,name:source.design?.name||source.name||'Retrovisor'};
      view.show(1,group,clips);
      if(!clips.some(c=>c.name===move))move='idle';
      find('[data-moves]').replaceChildren(...clips.map(({name})=>{
        const b=document.createElement('button');b.dataset.move=name;b.textContent=names[name]?.[es?0:1]??name;b.setAttribute('aria-pressed',String(name===move));
        b.onclick=()=>{move=name;view.play(name);all('[data-move]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));};return b;
      }));
      view.play(move);
      if(clips.length)rememberCharacter({glb:new Uint8Array(buffer),name:done.name,...(kind==='mesh'?{}:{design:source.design,joints:source.joints})});
      const from=kind==='mesh'?s.before+' △':s.pieces+lang(' piezas',' pieces');
      find('[data-facts]').textContent=from+' → 1 '+lang('malla','mesh')+' · '+s.triangles+' △ · '+s.texture+' px'+(s.bones?' · '+s.bones+lang(' huesos',' bones')+' · '+clips.length+lang(' movimientos',' moves'):'')+' · '+Math.round(s.bytes/1024)+' KB';
      const loose=result.skin?.loose??[];
      if(result.repairs)notes=result.repairs;
      status.textContent=[notes.length&&lang('Arreglado al leer: ','Fixed while reading: ')+notes.join('. ')+'.',loose.length&&lang('No tocan el cuerpo: ','Not touching the body: ')+loose.join(', ')+'.'].filter(Boolean).join(' ');
      shown={done,source,paint,facts:find('[data-facts]').textContent};
      buttons();
    }catch(error){
      if(mine!==turn||!dialog.open)return;
      // A plan with a mistake leaves the last good model ready to use.
      if(shown){({done,source,paint}=shown);find('[data-facts]').textContent=shown.facts;}
      status.textContent=error.message;buttons();
    }
  }
  all('[data-look]').forEach(b=>{b.onclick=()=>{look=b.dataset.look;all('[data-look]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));return build();};});
  const text=find('textarea'),brief=find('[data-brief]'),wanted=()=>brief.value.trim();
  text.value=figureText||example;brief.value=figureBrief;
  const closed=new AbortController();
  const create=find('[data-create]'),ready=busy=>{create.disabled=busy||!wanted();};
  modelLine(find('[data-link]'));
  brief.oninput=()=>ready(false);ready(false);
  find('[data-figure]').open=modelReady();
  // Only a person starts a request.
  const ask=async event=>{
    if(!event.isTrusted||create.disabled)return;
    if(!modelReady()){void openModelSettings();return;}
    ready(true);status.textContent=lang('El modelo está escribiendo tu personaje…','The model is writing your character…');
    const prompt=figureGuide(wanted(),undefined,lang('Spanish','English')),cut=prompt.lastIndexOf('\n');
    let figure,failed;
    // A reply cut short still holds its complete lines.
    try{const {value}=await askModel({instructions:prompt.slice(0,cut),brief:prompt.slice(cut+1)},{signal:closed.signal});figure=Array.isArray(value)?value:value?.figure;}
    catch(error){failed=error;}
    if(!dialog.open)return;
    ready(false);
    if(!figure?.length){status.textContent=failed?modelError(failed):lang('La respuesta no era un plan completo. Vuelve a intentarlo.','The reply was not a complete plan. Try again.');return;}
    text.value=figure.every(l=>typeof l==='string')?figure.join('\n'):JSON.stringify({figure});find('[data-build]').click();
  };
  create.onclick=ask;brief.onkeydown=e=>{if(e.key==='Enter')return ask(e);};
  find('[data-build]').onclick=()=>{
    try{const input=readFigure(text.value);if(!input.figure)throw Error(lang('Falta la lista "figure".','The "figure" list is missing.'));source={kind:'figure',input};paint={};notes=[];return build();}
    catch(error){status.textContent=error.message;}
  };
  find('[data-guide]').onclick=async()=>{
    const prompt=figureGuide(wanted()||lang('[Describe aquí tu personaje]','[Describe your character here]'),undefined,lang('Spanish','English'));
    try{await navigator.clipboard.writeText(prompt);status.textContent=lang('Prompt copiado.','Prompt copied.');}
    catch{text.value=prompt;text.select();status.textContent=lang('Copia el texto seleccionado con Ctrl+C.','Copy the selected text with Ctrl+C.');}
  };
  const download=(blob,name)=>{const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);};
  all('[data-sheet]').forEach(b=>{b.onclick=()=>{
    const {width,height,data}=done.sheet[b.dataset.sheet],canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
    canvas.getContext('2d').putImageData(new ImageData(data,width,height),0,0);
    canvas.toBlob(blob=>download(blob,'retrovisor-'+b.dataset.sheet+'.png'));
  };});
  all('[data-painted]').forEach(field=>{field.onchange=async()=>{
    const [file]=field.files,side=field.dataset.painted;field.value='';
    if(!file||!done?.sheet)return;
    try{
      const bitmap=await createImageBitmap(file),size=512,canvas=document.createElement('canvas');canvas.width=canvas.height=size;
      const context=canvas.getContext('2d',{willReadFrequently:true});context.drawImage(bitmap,0,0,size,size);bitmap.close();
      const image=context.getImageData(0,0,size,size);
      paint={...paint,[side]:{width:size,height:size,data:maskPainted(image.data,done.sheet[side].data,size)}};
      await build();
    }catch{status.textContent=lang('No se pudo leer la imagen.','The picture could not be read.');}
  };});
  find('[data-unpaint]').onclick=()=>{paint={};return build();};
  find('[data-model]').onchange=async event=>{
    const [file]=event.target.files;event.target.value='';
    if(!file)return;
    try{
      if(file.size>MAX_GLB_BYTES)throw Error(lang('El archivo supera 25 MB.','File exceeds 25 MB.'));
      status.textContent=lang('Leyendo el modelo…','Reading the model…');
      const group=await parseGlbGroup(await file.arrayBuffer(),file.name),name=file.name.replace(/\.glb$/i,'');
      source={kind:'mesh',name,mesh:{...modelTriangles(group),name}};paint={};
      find('[data-before]').textContent=lang('Antes · ','Before · ')+file.name;
      showBefore(group);await build();
    }catch(error){status.textContent=error.message;}
  };
  find('[data-file]').onclick=()=>download(new Blob([done.buffer],{type:'model/gltf-binary'}),'retrovisor-'+look+'.glb');
  find('[data-insert]').onclick=async()=>{
    const {importGlbFromBuffer}=await import('../viewport/json-import.js'),result=await importGlbFromBuffer(done.buffer.slice(0),done.name+'.glb');
    if(result.success===false){status.textContent=result.error;return;}
    dialog.close();document.getElementById('object-studio')?.close();
  };
  find('[data-close]').onclick=()=>dialog.close();
  dialog.onkeydown=event=>event.stopPropagation();
  dialog.onclose=()=>{turn++;closed.abort();figureText=text.value;figureBrief=brief.value;view.dispose();dialog.remove();};
  buttons();
  if(source){find('[data-before]').textContent=lang('Antes · piezas','Before · pieces');showBefore(buildObject(recipe));build();}
  else find('[data-figure]').open=true;
}
