import { Vector3 } from 'three';
import { validateToolArguments } from '../agent/tool-validation.js';
import { editCamera } from '../viewport/scene-settings.js';
import { downloadPlan } from './plan-file.js';
import { actorCamera } from './actor-camera.js';
import { panelCamera } from './panel-fit.js';
import { resolveSet, placementFits } from './layout.js';
import { actorTargets, itemBasis } from './targets.js';
import { numberLocale } from '../shared/english.js';

const cm=m=>(m*100).toLocaleString(numberLocale(),{maximumFractionDigits:1})+' cm';
const title=(part,i)=>part.label||part.name||part.of||'Pieza '+(i+1);
const hand=key=>key==='rightHand'?'Mano derecha':'Mano izquierda';

function describe(plan,f){
  if(f.kind==='placement'){
    const o=plan.items[f.item];
    const label=o.kind==='window'?'Ventana en la pared':'Sobre la mesa';
    return [label+' · '+title(o,f.item),'Desplazamiento de '+cm(f.distance)+'.'];
  }
  if(f.kind==='glazing')return ['Rosetón · '+title(plan.items[f.item],f.item),
    'Se adelanta '+cm(f.distance)+' para que el arco no tape el cristal.'];
  if(f.kind==='clearSeat')return ['Banco · '+title(plan.items[f.support],f.support),
    'El personaje avanza '+cm(f.distance)+' para liberar las piernas.'];
  if(f.kind==='panels')return ['Paneles · '+title(plan.items[f.copy],f.copy),
    'Unión de dos piezas en espejo. Huecos iniciales de '+f.gaps.map(cm).join(' y ')+'.'];
  if(f.kind==='origin')return ['Origen · '+title(plan.items[f.item],f.item),
    f.count+' piezas usaban dos veces la posición del conjunto. Ahora sus coordenadas son locales.'];
  if(f.kind==='roof')return ['Tejado · '+title(plan.items[f.item],f.item),
    'La cubierta sigue la planta circular del soporte.'];
  if(f.kind==='deck')return ['Plataforma · '+title(plan.items[f.item],f.item),
    'Elevada '+cm(f.gap)+' hasta la cota compartida por pies y soportes.'];
  if(f.kind==='rail')return ['Barandilla · '+title(plan.items[f.item],f.item),
    f.count+' columnas hasta la barra superior. Separación inicial de '+cm(f.gap)+'.'];
  if(f.kind==='beacon')return [title(plan.items[f.item],f.item)+' → '+title(plan.items[f.support],f.support),
    'Poste ajustado entre su base y la luz. Separación inicial de '+cm(f.gap)+'.'];
  if(f.kind==='upright')return [title(plan.items[f.item],f.item)+' → '+title(plan.items[f.support],f.support),
    (f.count===1?'Un apoyo':f.count+' apoyos')+' entre el suelo y la pieza superior. Separación inicial de '+cm(f.gap)+'.'];
  if(f.kind==='exchange')return ['Conversación','Se orientan los pies, el torso y la mirada de las dos figuras sin moverlas de sitio.'];
  if(f.kind==='cap')return ['Cubierta · '+title(plan.items[f.item],f.item),
    'Se cierra un hueco de '+cm(f.distance)+' sobre la torre sin separar sus remates.'];
  if(f.kind==='floorPath')return ['Paso '+(f.path+1),'Se apoya en el suelo para no cruzar dos tableros a media altura.'];
  if(f.kind==='front')return ['Fachada · '+title(plan.items[f.item],f.item),
    'Retrasada '+cm(f.distance)+' para alinear los huecos sin atravesar el edificio vecino.'];
  if(f.kind==='canopy')return ['Rótulo · '+title(plan.items[f.item],f.item),
    'Elevado '+cm(f.gap)+' sobre la tela del toldo.'];
  if(f.kind==='shore')return [title(plan.items[f.item],f.item)+' → '+title(plan.items[f.support],f.support),
    'Apoyo en la orilla · '+(f.gap>0?'sube ':'baja ')+cm(Math.abs(f.gap))+'.'];
  if(f.kind==='sightline')return ['Farola · '+title(plan.items[f.item],f.item),
    'Desplazada '+cm(f.distance)+' para no tapar el rótulo.'];
  if(f.kind==='link')return ['Soportes · '+plan.items[f.item].def,
    'Se han orientado dos cilindros. Holgura inicial de '+cm(f.gap)+'.'];
  if(f.kind==='joint'){
    const [a,b]=[f.item,f.support].map(i=>title(plan.items[i],i));
    return [a+' → '+b,'Separación de '+cm(f.gap)+'. Tubo prolongado '+cm(f.distance)+'.'];
  }
  const actor=plan.actors[f.actor];
  if(f.kind==='legs')return ['Rodillas · '+(actor.name||'Personaje '+(f.actor+1)),
    'Separación de '+cm(f.width)+' y pies recogidos '+cm(f.tuck)+'.'+(f.back?' Postura retrasada '+cm(f.back)+'.':'')];
  if(f.kind==='ledge')return ['Borde · '+(actor.name||'Personaje '+(f.actor+1)),
    'Desplazamiento de '+cm(f.distance)+' hacia el interior para apoyar las dos suelas.'];
  if(f.kind==='footing')return ['Apoyo · '+(actor.name||'Personaje '+(f.actor+1)),
    'Suelas apoyadas en una base de '+cm(f.rise)+(f.lift?' con el cuerpo erguido.':' flexionando las rodillas.')];
  if(f.kind==='pack')return ['Mochila · '+actor.attach[f.pin].of,
    'Separación de '+cm(f.gap)+'. Carga bajada '+cm(f.distance)+'.'];
  const motion=[f.twist&&'giro de '+f.twist+'°',f.lean&&'inclinación de '+f.lean+'°'].filter(Boolean).join(' e ');
  return [hand(f.limb)+' · '+(actor.name||'Personaje '+(f.actor+1)),'Faltaban '+cm(f.gap)+'. Torso con '+motion+'.'];
}

// Keep the same lens and eye for both versions, even when the actor turns.
function closeUp(plan,f){
  if(f.kind==='panels')return panelCamera(plan,f);
  if(['placement','glazing','clearSeat'].includes(f.kind))return;
  if(['link','sightline','beacon','upright','exchange','cap','floorPath','front','canopy','shore','rail','roof','deck','origin'].includes(f.kind))return;
  let target,delta;
  if(f.kind==='joint'){
    const cap=plan.items[f.support];
    if(cap.def)return; // A definition can have many world-space instances.
    const size=cap.size.map(v=>v*(cap.scale??1));
    target=new Vector3(cap.x,cap.y??size[1]/2,cap.z);
    const i=cap.kind==='cylinder'?1:size.indexOf(Math.min(...size));
    delta=new Vector3(1,.24,.35);
    if(i===0)delta.set(.25,.34,1);
    delta.transformDirection(itemBasis(cap)).multiplyScalar(Math.max(.26,Math.max(...size)*3.2));
  }else{
    if(f.kind==='pack')return actorCamera({...plan,snap:false},f.actor,'back');
    const a=plan.actors[f.actor],s=a.scale??1,yaw=(a.yaw??0)*Math.PI/180;
    const goal=f.kind==='legs'?[0,.4,.32]:['footing','ledge'].includes(f.kind)?[0,.16,.03]:
      actorTargets(plan.items,{...a,era:plan.era}).goals[f.limb];
    const axis=new Vector3(0,1,0);
    target=new Vector3(...goal).multiplyScalar(s).applyAxisAngle(axis,yaw).add(new Vector3(a.x,a.y??0,a.z));
    delta=new Vector3(goal[0]<0?-.63:.63,.23,.74).applyAxisAngle(axis,yaw)
      .multiplyScalar(s*(['legs','footing','ledge'].includes(f.kind)?1.65:1));
  }
  return {camera:[...delta.add(target).toArray(),...target.toArray()],fov:32};
}

export function mountFits(root,message,busy,compare){
  root.innerHTML=`
    <summary></summary>
    <ul></ul>
    <div class="ai-swing-controls">
      <button type="button" data-compare></button>
      <button type="button" data-save>Descargar plano ajustado</button>
    </div>`;
  const summary=root.querySelector('summary'),list=root.querySelector('ul');
  const swap=root.querySelector('[data-compare]'),save=root.querySelector('[data-save]');
  function hide(){
    root.hidden=true;
    list.replaceChildren();
    swap.onclick=save.onclick=null;
  }
  function show(command,args,shot,initialSnap=args.snap){
    hide();
    if(command!=='compose_set')return;
    // Inspect only an accepted plan. Invalid or partial JSON is never rendered.
    const input=validateToolArguments(command,args);
    const {plan,adjustments}=resolveSet({...input,snap:true});
    // Routine table or window placement is automatic. Offer the comparison
    // when the source explicitly disabled it, including after switching back.
    const literal=input.snap===false||initialSnap===false;
    const fits=adjustments.fits??(literal?placementFits(input,plan,adjustments):[]);
    if(!fits.length)return;
    const raw=input.snap===false;
    summary.textContent='Montaje · '+fits.length+(fits.length===1?' ajuste':' ajustes')+(raw?' sin aplicar':'');
    for(const f of fits){
      const row=document.createElement('li'),label=document.createElement('strong');
      const detail=document.createElement('span');
      [label.textContent,detail.textContent]=describe(plan,f);
      row.append(label,detail);
      const view=closeUp(plan,f);
      if(view&&view.camera.every(v=>Number.isFinite(v)&&Math.abs(v)<=180)){
        const focus=document.createElement('button');
        focus.type='button';
        focus.textContent='Ver';
        focus.setAttribute('aria-label','Ver '+label.textContent);
        focus.onclick=()=>{
          if(busy())return;
          shot=view;
          editCamera({position:view.camera.slice(0,3),target:view.camera.slice(3),fov:view.fov});
          message.textContent='Puedes comparar desde esta cámara. Ctrl+Z recupera la vista anterior.';
        };
        row.append(focus);
      }
      list.append(row);
    }
    swap.textContent=raw?'Ver con ajustes':'Ver sin ajustes';
    swap.onclick=()=>{if(!busy())compare(raw,shot);};
    save.onclick=()=>{
      try{
        downloadPlan({command,args:plan},true);
        message.textContent='Plano ajustado guardado. El original sigue en el editor.';
      }catch{message.textContent='El plano ajustado excede los límites. Guarda la escena desde Archivo.';}
    };
    root.hidden=false;
  }
  return {show,hide};
}
