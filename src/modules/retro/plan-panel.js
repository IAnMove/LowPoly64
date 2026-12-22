import { consoleEra, isGameArt } from '../shared/game-art.js';
import { mountWatchPanel } from './watch-panel.js';
import { heroRow } from './hero.js';
import { state } from '../shared/state.js';
import { completeCamera } from './aim.js';
import { actorCamera } from './actor-camera.js';
import { listParts, isolate } from './isolate.js';
import { mountWorld } from './world-panel.js';
import { effectiveLook } from './realms.js';
import { mountWardrobe } from './wardrobe.js';
import { downloadPlan } from './plan-file.js';
import { mountFits } from './fit-panel.js';
import { mountSwing } from './swing-panel.js';
import { mountTexturePanel } from './texture-panel.js';
import { carryDependents, shiftRow } from './carry.js';
import { on } from '../../event-bus.js';
import './wardrobe.css';

export const briefs={
  actor:'Crea un vendedor de mercadillo de los 90 estilo PS2, corpulento, con bigote, gorro ruso y chaqueta de cuero con borreguito. Plano de cintura, con los brazos abiertos como si me ofreciera una ganga.',
  set:'Un tren eléctrico verde atraviesa un pueblo nevado de los años 90 en una curva entre abetos y abedules. Casas de madera, un arroyo con puente y un coche rojo en el paso a nivel. Vista aérea oblicua, estilo PS2.',
};

// Only the two validated numeric/data contracts can be replayed. A recipe
// is never interpreted as HTML, JavaScript, an asset URL or an MCP command.
export async function replay({command,args},portraitIndex,detailIndex,comparisonPose) {
  if (!['compose_set','design_actor'].includes(command)) throw Error('Plano desconocido.');
  const [{executeAgentCommand},{startSceneSession}]=await Promise.all([
    import('../agent/agent-command-api.js'),import('../agent/scene-session.js'),
  ]);
  const session=startSceneSession('new','Plano retro');
  try {
    const result=await executeAgentCommand(command,args);
    if (!result.ok) throw Error(result.error?.message||'Revisa el plano.');
    if(command==='compose_set'&&Number.isInteger(portraitIndex)&&args.camera?.length===6){
      const [{clearPortrait},{editCamera}]=await Promise.all([
        import('./portrait-view.js'),import('../viewport/scene-settings.js'),
      ]);
      const groups=state.userObjects.children;
      const actor=groups.find(g=>g.userData.retroActorRow===portraitIndex);
      const original={position:args.camera.slice(0,3),target:args.camera.slice(3),fov:args.fov};
      const found=clearPortrait(groups,actor,original,state.camera?.aspect);
      if(found?.report.changed)editCamera(found.camera);
      if(found)result.data.framing=found.report;
    }
    if(command==='compose_set'&&Number.isInteger(detailIndex)){
      const [{detailCamera},{editCamera}]=await Promise.all([
        import('./portrait-view.js'),import('../viewport/scene-settings.js'),
      ]);
      const groups=state.userObjects.children;
      const item=groups.find(g=>g.userData.retroItemRow===detailIndex);
      const found=detailCamera(groups,item,state.camera?.aspect);
      if(found)editCamera(found.camera);
      result.data.framing=found?.report??{changed:false,tried:0,detail:true};
    }
    if(comparisonPose){
      const {editCamera}=await import('../viewport/scene-settings.js');
      editCamera(comparisonPose);
    }
    session.finish(true);
    return result.data;
  }catch(error){
    session.finish(false);
    throw error;
  }
}

export function mountPlan(panel,busy,onResult) {
  panel.innerHTML=`
    <summary>Editar el plano · 0 tokens</summary>
    <p data-plan-source></p>
    <div class="ai-choices">
      <label>Acabado<select name="era"><option value="ps2">PS2</option><option value="ps2plus">PS2+ · Ilustrado</option><option value="ps3">PS3 · Materiales</option><option value="ps1">PS1</option><option value="n64">N64</option></select></label>
      <label>Colocación<select name="snap"><option value="true">Ajuste local</option><option value="false">Literal de Flash</option></select></label>
      <label>Luz<select name="light">
        <option value="studio">Estudio</option><option value="snow">Nieve</option>
        <option value="warm">Cálida</option><option value="day">Día</option>
        <option value="dusk">Atardecer</option><option value="night">Noche</option>
      </select></label>
      <label>Plano<select name="shot"><option value="bust">Medio</option><option value="portrait">Primer plano</option><option value="full">Cuerpo entero</option></select></label>
    </div>
    <label class="ai-part">Mostrar en el editor<select name="part"></select></label>
    <div class="ai-swing ai-shift" hidden>
      <span>Mover esta pieza y lo que lleva encima</span>
      <div class="ai-slide">
        <label>X (m)<input type="number" name="shiftX" step=".1" value="0"></label>
        <label>Z (m)<input type="number" name="shiftZ" step=".1" value="0"></label>
        <label>Giro (°)<input type="number" name="shiftYaw" step="5" value="0"></label>
      </div>
      <button type="button" data-shift>Mover en la escena</button>
    </div>
    <label class="ai-part">Cámara de escena<select name="view">
      <option value="">Del plano</option><option value="level">A la altura del sujeto</option>
      <option value="front">Frontal</option><option value="three">Tres cuartos</option>
      <option value="high">Vista aérea</option>
      <option value="detail" data-detail>Detalle del motivo en la escena</option>
      <option value="face" data-person>Rostro del personaje</option>
      <option value="chest" data-person>Personaje a tres cuartos</option>
      <option value="back" data-person>Espalda y accesorios</option>
    </select></label>
    <label class="ai-part" hidden>Motivo para encuadrar con el personaje<select name="hero"></select></label>
    <details class="ai-watch" hidden></details>
    <details class="ai-atmos" hidden></details>
    <details class="ai-fits" hidden></details>
    <details class="ai-swing" hidden></details>
    <details class="ai-texture"><summary>Texturas aplicadas · PNG</summary></details>
    <details class="ai-wardrobe" hidden></details>
    <details class="ai-source"><summary>Ver y editar JSON</summary>
      <textarea spellcheck="false" aria-label="Plano en JSON"></textarea>
      <button type="button" data-save-plan>Descargar este plano</button>
    </details>
    <p>Se reconstruirá el plano con tus cambios. Ctrl+Z recupera la versión anterior.</p>
    <button type="button">Aplicar en local</button>
    <div role="status"></div>`;
  const source=panel.querySelector('textarea'), button=panel.querySelector(':scope > button');
  const message=panel.querySelector('[role=status]');
  const fields=[...panel.querySelectorAll(':scope > .ai-choices select')];
  const part=panel.querySelector('select[name=part]');
  const view=panel.querySelector('select[name=view]');
  const hero=panel.querySelector('[name=hero]');
  function updateView(args,reset=false){
    review.sync(args,command==='compose_set'&&!part.value,reset);
    const focus=heroRow(args.items,args.hero);
    hero.replaceChildren(new Option('Mantener la cámara del plano',''));
    for(const {id,label} of listParts(args)){
      if(!id.startsWith('items-'))continue;
      const i=Number(id.slice(6)),row=args.items[i];
      if(row.def)continue;
      const opt=new Option(label,String(i));
      hero.add(opt);
      if(row===focus)opt.selected=true;
    }
    hero.parentElement.hidden=command!=='compose_set'||!!part.value||hero.length<2;
    const orbit=Array.isArray(args.camera),cast=Array.isArray(args.actors)&&args.actors.length>0;
    const selected=hero.value!==''&&!hero.parentElement.hidden;
    view.parentElement.hidden=command!=='compose_set'||!!part.value||!(orbit||cast||selected);
    for(const option of view.options){
      if(option.value==='detail')option.disabled=!selected;
      else if(option.value)option.disabled=option.hasAttribute('data-person')?!cast:!orbit;
    }
    if(view.selectedOptions[0]?.disabled)view.value='';
  }
  const refreshTextures=mountTexturePanel(panel.querySelector('.ai-texture'),()=>state.userObjects,
    ()=>state.stage?.lighting?.world?state.scene.background?.image:null);
  on('scene:lighting',refreshTextures);
  on('scene:objects-changed',refreshTextures);
  const parse=()=>JSON.parse(source.value);
  const swing=mountSwing(panel.querySelector('details.ai-swing'),part,parse,args=>write(args),message,busy);
  const fits=mountFits(panel.querySelector('.ai-fits'),message,
    ()=>busy()||!!state.generationId||button.disabled||state.animationMode,(snap,shot)=>{
      const args=parse();
      if(snap&&initialSnap===undefined)delete args.snap;
      else args.snap=snap;
      panel.querySelector('[name=snap]').value=String(snap);
      write(args);
      void apply(shot);
    });
  const review=mountWatchPanel(panel.querySelector('.ai-watch'),{
    read:parse,
    busy:()=>busy()||!!state.generationId||button.disabled||state.animationMode,
    aspect:()=>state.camera?.aspect||1,
    async commit(next){
      const previous=parse();
      view.value='';
      write(next);
      updateView(next);
      if(await apply())return true;
      const error=message.textContent;
      write(previous);
      updateView(previous);
      message.textContent=error;
      return false;
    },
  });
  const write=args=>{
    review.invalidate();
    fits.hide();
    source.value=JSON.stringify(args,null,2);
    swing.reset();swing.update();
    message.textContent='';
  };
  hero.onchange=()=>{
    try{
      const args=parse();
      if(hero.value==='')delete args.hero;
      else args.hero=Number(hero.value);
      if(view.value!=='detail')view.value='';
      write(args);
      updateView(args);
    }catch{message.textContent='Corrige primero el JSON del plano.';}
  };
  const world=mountWorld(panel.querySelector('.ai-atmos'),parse,write,message);
  const wardrobe=mountWardrobe(panel.querySelector('.ai-wardrobe'),part,parse,write,message);
  let command,initialSnap,fromFlash,built;
  const shift=panel.querySelector('.ai-shift');
  const canShift=()=>{shift.hidden=command!=='compose_set'||!/^(items|actors)-/.test(part.value);};
  panel.querySelector('[data-shift]').onclick=async()=>{
    const inputs=['shiftX','shiftZ','shiftYaw'].map(n=>shift.querySelector('[name='+n+']'));
    const [x,z,yaw]=inputs.map(i=>i.valueAsNumber||0);
    if(!x&&!z&&!yaw){message.textContent='Escribe cuánto quieres mover o girar la pieza.';return;}
    let previous;
    try{
      previous=parse();
      write(shiftRow(previous,part.value,{x,z,yaw}));
    }catch(error){message.textContent=error instanceof SyntaxError?'Corrige primero el JSON del plano.':error.message;return;}
    // Show the whole scene, not the isolated piece.
    const id=part.value;part.value='';
    if(await apply())inputs.forEach(i=>{i.value=0;});
    else{const error=message.textContent;write(previous);message.textContent=error;}
    part.value=id;canShift();
  };
  panel.querySelector('[data-save-plan]').onclick=()=>{
    try{
      downloadPlan({command,args:parse()});
      message.textContent='Plano guardado. Ábrelo desde AI con «Abrir plano JSON».';
    }catch(error){
      message.textContent=error instanceof SyntaxError?'Corrige primero el JSON del plano.':error.message;
    }
  };
  function choices(args,reset=false,baseline=args) {
    const solo=command==='design_actor';
    const kinds=[...new Set((args.items??[]).map(row=>Array.isArray(row)?row[0]:row.kind).filter(Boolean))];
    const label=panel.querySelector('[data-plan-source]');
    label.textContent=solo?'Personaje paramétrico · El modelo eligió los rasgos, la ropa y la postura sobre un cuerpo base.':
      'Plano por composición · El modelo distribuyó las piezas del taller.'+
        (kinds.length?' Tipos usados · '+kinds.slice(0,12).join(', ')+(kinds.length>12?'…':''):'')+
        (args.actors?.length?' Incluye personajes paramétricos.':'');
    const previous=part.value;
    part.parentElement.hidden=solo;
    part.replaceChildren(new Option('Escena completa',''));
    if(!solo){
      for(const row of listParts(args))part.add(new Option(row.label,row.id));
      part.value=previous;
      if(part.selectedIndex<0)part.selectedIndex=0;
    }
    const values={shot:'bust',snap:true,...args,...effectiveLook(args,solo)};
    if(isGameArt(args.world?.art))values.era=args.world.art;
    for (const field of fields) {
      field.parentElement.hidden=solo?field.name==='snap':field.name==='shot';
      field.value=values[field.name];
    }
    if(reset)view.value='';
    updateView(args,reset);
    wardrobe(args,solo,reset);
    world(args,solo,!!part.value,reset,baseline);
    swing.sync(args,reset);
  }
  part.onchange=()=>{
    fits.hide();
    canShift();
    try {
      wardrobe(parse(),command==='design_actor');
      world(parse(),command==='design_actor',!!part.value);
      updateView(parse());
      swing.sync(parse());
      message.textContent='';
    }catch{message.textContent='Corrige primero el JSON del plano.';}
  };
  for (const field of fields) field.onchange=()=>{
    try {
      const args=parse();
      args[field.name]=field.name==='snap'?field.value==='true':field.value;
      if(field.name==='era'&&isGameArt(field.value)){
        args.era=consoleEra(field.value);
        args.world={...args.world,art:field.value};
        world(args,command==='design_actor',!!part.value);
      }else if(field.name==='era'&&consoleEra(args.world?.art)){
        if(args.era==='n64')delete args.world.art;
        else args.world.art=args.era==='ps1'?'psx':'ps2';
        if(!Object.keys(args.world).length)delete args.world;
        world(args,command==='design_actor',!!part.value);
      }
      write(args);
      if(field.name==='light')world(args,command==='design_actor',!!part.value);
    }catch{message.textContent='Corrige primero el JSON del plano.';}
  };
  source.oninput=()=>{review.invalidate();fits.hide();try{choices(parse());}catch{/* Allow partial edits. */}};
  button.onclick=()=>apply();
  async function apply(shot){
    if(state.generationId||busy())return;
    button.disabled=true;
    swing.reset();
    message.textContent='Construyendo…';
    try {
      const edited=parse(),{plan:args,moved}=command==='compose_set'?carryDependents(built,edited):{plan:edited,moved:[]};
      const carried=structuredClone(args);
      let portraitIndex,detailIndex;
      // A manual inspection camera takes precedence for this preview only.
      if(shot||view.value&&!view.parentElement.hidden){
        delete args.hero;
        delete args.framing;
      }
      if(shot)Object.assign(args,shot);
      else if(view.value&&!view.parentElement.hidden){
        if(view.value==='detail'){
          if(hero.value==='')throw Error('Selecciona el motivo que quieres ver de cerca.');
          detailIndex=Number(hero.value);
        }else if(view.selectedOptions[0]?.hasAttribute('data-person')){
          const {validateToolArguments}=await import('../agent/tool-validation.js');
          const index=Number(panel.querySelector('[name=cast]').value);
          portraitIndex=index;
          Object.assign(args,actorCamera(validateToolArguments(command,args),index,view.value));
        }else args.camera=orbitView(completeCamera(args),view.value);
      }
      const data=await replay(part.value?isolate(args,part.value):{command,args},part.value?undefined:portraitIndex,detailIndex);
      if(moved.length)write(carried);
      if(!part.value)built=carried;
      onResult(data);
      swing.applied();
      if(!part.value)fits.show(command,parse(),shot,initialSnap);
      refreshTextures();
      const missed=data.contacts?.filter(c=>c.gap>.002)??[];
      const gap=(100*Math.max(0,...missed.map(c=>c.gap))).toLocaleString('es-ES',{maximumFractionDigits:1});
      const note=missed.length===1?' Falta un apoyo por '+gap+' cm.':
        missed.length?' Hay '+missed.length+' apoyos fuera de alcance. Distancia máxima de '+gap+' cm.':'';
      const filled=data.filled?' Piezas apoyadas en superficies ('+data.filled+').':'';
      const cargo=data.cargo?.length?' Carga ajustada en la mochila ('+data.cargo.length+').':'';
      const room=data.interiors?' Se ha ajustado el interior.':'';
      const rail=data.rails?.length?' Carriles ajustados al apoyo de las ruedas ('+data.rails.length+').':'';
      const hit=data.obstructions?.[0];
      const turn=hit?' Revisa el panel '+hit.path+'. Choca con '+hit.obstacle+' al '+(hit.travel*100).toLocaleString('es-ES',{maximumFractionDigits:1})+' % del recorrido.':
        data.slide?.status==='ready'?' Desplazamiento listo para probar y exportar.':
        data.slide?.status==='static'?' Se ha conservado la pose fija. Revisa los apoyos o acorta el desplazamiento.':
        data.swing?.status==='ready'?' Giro listo para probar y exportar.':
        data.swing?.status==='static'?' Se ha conservado la pose fija. Revisa el apoyo o reduce el recorrido del giro.':'';
      const fixes=data.fitCount?' Montaje con '+data.fitCount+(data.fitCount===1?' ajuste.':' ajustes.'):'';
      const frame=data.framing;
      const framing=frame?.detail&&!frame.changed?' No se ha encontrado una vista despejada del motivo.':frame?.tried?' '+(frame.changed?'Reencuadre local.':'Se conserva el encuadre.')+
        ' Cámaras evaluadas '+frame.tried+'.':frame?' Se conservó la cámara original por el tamaño de la escena.':'';
      message.textContent=(fromFlash?'Aplicado sin llamar a Flash.':'Aplicado en local sin llamar al modelo.')+(moved.length?' Con la pieza se '+(moved.length===1?'ha movido 1 más.':'han movido '+moved.length+' más.'):'')+framing+fixes+cargo+filled+room+rail+note+turn;
      return true;
    }catch(e){message.textContent=e.message;return false;}
    finally{button.disabled=false;}
  }
  return (plan,original=plan,flash=true)=>{
    review.invalidate();
    panel.hidden=!plan;
    if(!plan)return;
    fromFlash=flash;
    panel.querySelector('[name=snap] [value=false]').textContent=flash?'Literal de Flash':'Posiciones originales';
    command=plan.command;
    initialSnap=plan.args.snap;
    built=structuredClone(plan.args);
    part.selectedIndex=0;
    canShift();
    write(plan.args);
    choices(plan.args,true,original?.args);
    fits.show(command,plan.args);
    refreshTextures();
    panel.open=true;
  };
}

// Local orbit presets preserve Flash's target, lens and object positions.
function orbitView([x,y,z,tx,ty,tz],view){
  const d=Math.hypot(x-tx,y-ty,z-tz);
  const yaw=view==='front'?0:view==='three'?Math.PI/5:Math.atan2(x-tx,z-tz);
  const angle=view==='high'?1:view==='three'?.19:0;
  const r=d*Math.cos(angle);
  return [tx+r*Math.sin(yaw),Math.max(.15,ty+d*Math.sin(angle)),tz+r*Math.cos(yaw),tx,ty,tz];
}
