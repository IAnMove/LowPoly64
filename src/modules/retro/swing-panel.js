import { state } from '../shared/state.js';
import { playAnimation, stopAnimation } from '../animation/animation.js';
import { on } from '../../event-bus.js';
import { swingPivots } from './assembly.js';
import { mountTurnMembers } from './turn-members.js';
import { editCamera } from '../viewport/scene-settings.js';
import { slideCamera, slideTrack, openContainer, contentCamera } from './slide-camera.js';
import { pivotCamera, pivotTrack } from './pivot-camera.js';
import { actionCamera, actionSubject } from './action-camera.js';

// No animation controls are shown for plans without a movable assembly.
export function mountSwing(root,part,parse,write,message,busy){
  root.innerHTML=`
    <summary>Movimiento articulado</summary>
    <label class="ai-part">Pieza móvil<select name="pivot"></select></label>
    <div class="ai-choices">
      <label data-axis>Eje<select name="axis">
        <option value="yaw">Vertical · Y</option><option value="pitch">Lateral · X</option>
        <option value="roll">Frontal · Z</option>
      </select></label>
      <label>Ciclo en segundos<input type="number" name="seconds" min=".5" step=".1" max="20"></label>
    </div>
    <label class="ai-part">Movimiento<select name="motion">
      <option value="swing">Ida y vuelta</option>
      <option value="turn">Vuelta continua</option>
      <option value="reverse">Vuelta continua inversa</option>
      <option value="slide">Desplazamiento recto</option>
    </select></label>
    <label data-range>Recorrido <span></span><input type="range" name="degrees" min="1" max="150" step="1"></label>
    <div class="ai-slide" hidden>
      <label>X · lateral<input type="number" name="dx" step="any" min="-180" max="180" required></label>
      <label>Y · altura<input type="number" name="dy" step="any" min="-180" max="180" required></label>
      <label>Z · fondo<input type="number" name="dz" step="any" min="-180" max="180" required></label>
      <small>Metros desde la posición inicial. El ciclo incluye la vuelta.</small>
    </div>
    <details class="ai-turn-members" hidden></details>
    <p>Al aplicar el plano, las manos y los pies vinculados a la pieza se mueven con ella. El GLB guarda la animación.</p>
    <div class="ai-swing-controls">
      <button type="button" hidden>Probar giro</button>
      <button type="button" data-focus-action hidden title="Busca una vista de la cara y el gesto. Ctrl+Z vuelve a la cámara anterior.">Enfocar acción</button>
      <button type="button" data-focus-content hidden title="Mira la carga por encima del borde durante todo el recorrido. Ctrl+Z vuelve a la cámara anterior.">Ver contenido</button>
    </div>`;
  const field=name=>root.querySelector('[name='+name+']');
  const pivot=field('pivot'),axis=field('axis'),degrees=field('degrees'),seconds=field('seconds');
  const motion=field('motion'),range=root.querySelector('[data-range]');
  const delta=root.querySelector('.ai-slide');
  const offsets=['dx','dy','dz'].map(field);
  const sliding=()=>motion.value==='slide';
  const play=root.querySelector('button'),focus=root.querySelector('[data-focus-action]');
  const content=root.querySelector('[data-focus-content]');
  const members=mountTurnMembers(root.querySelector('.ai-turn-members'),parse,write,message,busy);
  let previous,playing;
  const label=()=>{root.querySelector('span').textContent='±'+degrees.value+'°';};
  const attached=()=>state.userObjects?.children.find(group=>group.userData?.retroSwing||group.userData?.retroSlide);
  function options(args,selected){
    const labels=swingPivots(args.items,sliding());
    pivot.replaceChildren(new Option('Sin movimiento',''),...labels.map(p=>new Option(p,p)));
    if(selected&&!labels.includes(selected))pivot.add(new Option('Revisa la pieza',selected));
    pivot.value=selected??'';
  }
  function restore(args){
    offsets.forEach((field,i)=>field.value=String(args.slide?.by?.[i]??[0,.2,0][i]));
  }
  function reset(){
    if(playing&&state.animationMixer?.getRoot()===playing)stopAnimation();
    playing=null;
    play.textContent=sliding()?'Probar movimiento':'Probar giro';
    play.setAttribute('aria-pressed','false');
  }
  function update(){
    const group=attached();
    if(playing&&playing!==group)reset();
    let matches=false;
    try{matches=previous===JSON.stringify(parse());}catch{}
    play.hidden=!group||!matches||!!part.value;
    const linked=actionSubject(group);
    if(!playing)play.textContent=sliding()?'Probar movimiento':'Probar giro';
    focus.hidden=play.hidden||(sliding()?!slideTrack(group):!linked&&!pivotTrack(group));
    content.hidden=play.hidden||!sliding()||!openContainer(group);
    focus.textContent=sliding()?'Enfocar recorrido':linked?'Enfocar acción':'Enfocar giro';
    focus.title=(sliding()?'Encuadra la trayectoria completa y a quienes la acompañan.':linked?'Busca una vista de la cara y el gesto.':'Busca una vista despejada durante el giro.')+
      ' Ctrl+Z vuelve a la cámara anterior.';
    for(const input of [degrees,seconds,axis,...offsets])input.disabled=!pivot.value;
    range.hidden=motion.value!=='swing';
    root.querySelector('[data-axis]').hidden=sliding();
    delta.hidden=!sliding();
    label();
  }
  play.onclick=()=>{
    if(busy()||state.generationId||state.animationMode)return;
    const group=attached();
    if(!group||(playing&&state.animationMixer?.getRoot()===playing)){reset();return;}
    playAnimation(group);
    playing=group;
    play.textContent=sliding()?'Detener movimiento':'Detener giro';
    play.setAttribute('aria-pressed','true');
  };
  content.onclick=()=>{
    if(busy()||state.generationId||state.animationMode)return;
    const shot=contentCamera(state.userObjects,attached(),state.camera);
    if(!shot)return;
    editCamera(shot);
    message.textContent='Vista del interior durante el recorrido. Ctrl+Z recupera la vista anterior.';
  };
  focus.onclick=()=>{
    if(busy()||state.generationId||state.animationMode)return;
    const group=attached(),linked=actionSubject(group);
    const shot=sliding()?slideCamera(state.userObjects,group,state.camera):linked?actionCamera(state.userObjects,group,state.camera.aspect):
      pivotCamera(state.userObjects,group,state.camera);
    if(!shot)return;
    editCamera(shot.camera);
    const note=shot.faceHidden||shot.obscured?' Puede haber obstáculos durante el recorrido.':'';
    message.textContent=(sliding()?'Cámara centrada en el recorrido.':linked?'Cámara centrada en el gesto.':'Cámara centrada en el giro.')+
      note+' Ctrl+Z recupera la vista anterior.';
  };
  degrees.oninput=label;
  root.onchange=event=>{
    try{
      const args=parse();
      if(!seconds.checkValidity()||!seconds.value){
        seconds.value=String(args.slide?.seconds??args.swing?.seconds??4);
        message.textContent='El ciclo debe durar entre 0,5 y 20 segundos.';
        return;
      }
      if(event.target===motion){
        const keep=swingPivots(args.items,sliding()).includes(pivot.value);
        options(args,keep?pivot.value:'');
      }
      const by=offsets.map(f=>+f.value);
      if(sliding()&&pivot.value&&(offsets.some(f=>!f.checkValidity())||Math.hypot(...by)<.001)){
        restore(args);
        message.textContent='Indica al menos 1 mm de recorrido y hasta 180 m por eje.';
        return;
      }
      delete args.slide;
      delete args.swing;
      if(sliding()&&pivot.value)args.slide={part:pivot.value,by,seconds:+seconds.value};
      else if(pivot.value){
        const travel=motion.value==='swing'?+degrees.value:motion.value==='reverse'?-360:360;
        args.swing={pivot:pivot.value,axis:axis.value,degrees:travel,seconds:+seconds.value};
      }
      write(args);
      members(args);
      reset();update();
    }catch{message.textContent='Corrige primero el JSON del plano.';}
  };
  on('scene:objects-changed',update);
  window.addEventListener('retrovisor:workspace',event=>{if(event.detail!=='ai')reset()});
  function sync(args,original=false){
    reset();
    const pivots=swingPivots(args.items,true);
    root.hidden=!!part.value||!pivots.length&&!args.swing&&!args.slide;
    if(original){
      previous=JSON.stringify(args);
      root.open=!!(args.swing||args.slide);
    }
    if(root.hidden)return;
    axis.value=args.swing?.axis??'yaw';
    const travel=args.swing?.degrees??25;
    const translate=args.slide||!args.swing&&!swingPivots(args.items).length;
    motion.value=translate?'slide':travel===360?'turn':travel===-360?'reverse':'swing';
    options(args,args.slide?.part??args.swing?.pivot);
    members(args);
    degrees.value=motion.value==='swing'?travel:25;
    seconds.value=args.slide?.seconds??args.swing?.seconds??4;
    restore(args);
    update();
  }
  function applied(){
    previous=JSON.stringify(parse());
    update();
  }
  return {sync,applied,reset,update};
}
