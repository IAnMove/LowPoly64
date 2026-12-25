import { previewFocus, sameOutline, sketchBounds } from './sketch-previews.js';
import { rankDrafts } from './draft-rank.js';
import { keyHint, resemblesSecret } from './direct-target.js';
import { numberLocale } from '../shared/english.js';

export const sketchControls = `
  <div class="ai-process" hidden>
    <label for="ai-process">Creación</label>
    <select id="ai-process" aria-describedby="ai-process-hint">
      <option value="simple">Simple · 1 petición</option>
      <option value="quality">Máxima calidad · 2 pasos</option>
    </select>
    <small id="ai-process-hint" hidden>Un envío para 3 bocetos. Elige uno y ábrelo gratis o pide el acabado con otro envío.</small>
    <button type="button" data-resume-sketch hidden>Volver a los bocetos · 0 tokens</button>
    <section class="ai-sketch-board" aria-label="Comparar bocetos" hidden>
      <div class="ai-sketch-top">
        <strong>Elige la forma</strong>
        <select aria-label="Vista de los bocetos" data-sketch-view>
          <option value="angle">Tres cuartos</option>
          <option value="front">Frente</option>
          <option value="side">Perfil</option><option value="top">Planta</option>
        </select>
      </div>
      <div class="ai-sketch-list" role="group" aria-label="Elegir boceto"></div>
      <div class="ai-sketch-detail" aria-live="polite"></div>
      <details class="ai-sketch-focus" hidden>
        <summary>Afinar el acabado · opcional</summary>
        <label for="ai-sketch-priority">Pieza prioritaria</label>
        <select id="ai-sketch-priority" aria-describedby="ai-sketch-coverage"></select>
        <small id="ai-sketch-coverage" aria-live="polite"></small>
        <label for="ai-sketch-direction">Indicaciones para el acabado</label>
        <textarea id="ai-sketch-direction" maxlength="240" rows="2" placeholder="Une el tejado a la torre y deja el ojo a la vista."></textarea>
      </details>
      <details class="ai-sketch-errors" hidden>
        <summary>Bocetos descartados</summary><div></div>
      </details>
      <div class="ai-sketch-actions">
        <button type="button" data-open-sketch disabled>Abrir · 0 tokens</button>
        <button type="button" data-leave-sketch>Descartar bocetos</button>
      </div>
      <small data-sketch-send></small>
    </section>
  </div>`;

const format=n=>n.toLocaleString(numberLocale(),{useGrouping:'always'});
function notes({check,plan,features,similar,intended,size}){
  const summary=[];
  if(similar)summary.push('Contorno casi idéntico a '+similar+' en las cuatro vistas');
  if(intended&&size.some((n,k)=>Math.abs(n/intended[k]-1)>.35))
    summary.push('Medidas previstas · '+intended.join(' × ')+' cm');
  if(plan.unattached?.meshes)summary.push('Sin apoyo · '+plan.unattached.meshes);
  const hidden=plan.free.visibility?.hidden??[];
  const covered=features.filter(id=>hidden.includes(id)||plan.free.visibility?.obscuredFromFront?.includes(id));
  if(covered.length)summary.push('Revisa de frente · '+covered.join(', '));
  else if(hidden.length)summary.push('Ocultas · '+hidden.length);
  if(check?.best)summary.push('El mejor construido · '+check.score+' de 100');
  else if(check?.reasons.length)summary.push('Construcción '+check.score+' de 100 · '+check.reasons.join(', '));
  if(plan.changes.length)summary.push('Ajustes locales · '+plan.changes.length);
  return summary;
}

export function sketchBoard(el,changed,open){
  const root=el('.ai-process'), process=el('#ai-process'), help=el('#ai-process-hint');
  const board=el('.ai-sketch-board'),list=el('.ai-sketch-list'),view=el('[data-sketch-view]');
  const detail=el('.ai-sketch-detail'),errors=el('.ai-sketch-errors'),send=el('[data-sketch-send]');
  const load=el('[data-open-sketch]'),leave=el('[data-leave-sketch]');
  const resume=el('[data-resume-sketch]');
  const fine=el('.ai-sketch-focus'),summary=fine.querySelector('summary');
  const priority=el('#ai-sketch-priority'),coverage=el('#ai-sketch-coverage'),direction=el('#ai-sketch-direction');
  let group,choice,saved,serial=0;
  const quality=()=>process.value==='quality';
  function reset(){
    group=choice=saved=undefined;
    serial++;
    list.replaceChildren();
    fine.open=false;
    fine.hidden=true;
    priority.replaceChildren();
    direction.value=coverage.textContent='';
    direction.setCustomValidity('');
    errors.querySelector('div').replaceChildren();
    errors.hidden=board.hidden=true;
    errors.open=false;
    detail.textContent=send.textContent='';
  }
  function draw(){
    coverage.textContent='Elige una pieza en la lista o tócala en el boceto seleccionado.';
    for(const entry of group?.valid??[]){
      const image=entry.images[view.value];
      const canvas=entry.button.querySelector('canvas'),ctx=canvas.getContext('2d');
      canvas.hidden=!image||!ctx;
      if(canvas.hidden)continue;
      canvas.width=canvas.height=image.side;
      let pixels=image.pixels;
      if(fine.open&&entry===choice&&choice.priority){
        const index=choice.plan.design.parts.findIndex(p=>p.name===choice.priority);
        const focus=previewFocus(image,index);
        pixels=focus.pixels;
        const cover=choice.plan.design.parts[focus.blocker]?.name;
        coverage.textContent=focus.area?'Visible desde aquí · '+focus.pct+' %.'+
          (cover?' Las rayas marcan la parte oculta. La tapa sobre todo «'+cover+'».':''):
          'La pieza es muy pequeña desde aquí. Prueba otra vista.';
        const box=sketchBounds(choice,[choice.priority])[0];
        if(box)coverage.textContent+=' Tamaño con copias · '+box[2].join(' × ')+' cm.';
      }
      ctx.putImageData(new ImageData(pixels,image.side,image.side),0,0);
    }
  }
  function announce(){
    const detail=choice?.priority??(choice?.direction?.trim()?'Con indicaciones':'opcional');
    summary.textContent='Afinar el acabado · '+detail;
    serial++;
    changed(choice);
  }
  function choose(entry){
    choice=entry;
    fine.hidden=!choice;
    priority.replaceChildren(new Option('Automática',''));
    for(const part of choice?.plan.design.parts??[])priority.add(new Option(part.name,part.name));
    priority.value=choice?.priority??'';
    direction.value=choice?.direction??'';
    direction.setCustomValidity('');
    for(const item of group.valid)item.button.setAttribute('aria-pressed',String(item===choice));
    detail.textContent=choice?
      [choice.letter+' · '+choice.plan.design.name,choice.size.join(' × ')+' cm (ancho, alto, fondo)',...notes(choice)].join(' · '):
      'Compara la forma y los apoyos. La escena sigue intacta.';
    load.textContent=(choice?'Abrir '+choice.letter:'Abrir')+' · 0 tokens';
    draw();
    announce();
  }
  // Account for every returned completion, even if a later compile
  // fails. Providers can omit counters. Never extrapolate missing usage.
  function account(usage){
    if(!group)return;
    const prev=group.usage;
    group.usage={
      calls:(prev?.calls??0)+1,
      input:(prev?.input??0)+(usage?.input??0),
      output:(prev?.output??0)+(usage?.output??0),
      missing:(prev?.missing??0)+(usage?.input||usage?.output?0:1),
    };
    return prev;
  }
  function present(compiled,usage,remote=false){
    reset();
    group={...compiled};
    if(remote)account(usage);
    const {list:ranked,best}=rankDrafts(group.valid);
    for(const {draft,score,reasons} of ranked)draft.check={score,reasons,best:draft===best};
    for(const [i,entry] of group.valid.entries()){
      entry.similar=group.valid.slice(0,i).find(item=>sameOutline(item.images,entry.images))?.letter;
      const button=document.createElement('button');
      button.type='button';
      button.innerHTML='<canvas aria-hidden="true"></canvas><strong></strong><small></small>';
      const label=entry.letter+' · '+entry.plan.design.name;
      button.querySelector('strong').textContent=label;
      const subtitle=entry.similar?'Similar a '+entry.similar:entry.plan.free.strokes+' trazos';
      button.querySelector('small').textContent=subtitle;
      if(entry.check.best)button.querySelector('small').append(' · Más sólido');
      button.setAttribute('aria-label','Elegir '+label+' · '+subtitle);
      button.setAttribute('aria-pressed','false');
      button.onclick=event=>{
        if(entry!==choice||!fine.open)return choose(entry);
        const canvas=button.querySelector('canvas'),image=entry.images[view.value];
        if(!image||event.target!==canvas||priority.disabled)return;
        const rect=canvas.getBoundingClientRect();
        const x=Math.floor((event.clientX-rect.left)*image.side/rect.width);
        const y=Math.floor((event.clientY-rect.top)*image.side/rect.height);
        if(x<0||y<0||x>=image.side||y>=image.side)return;
        const part=entry.plan.design.parts[image.owners[y*image.side+x]];
        if(part){
          priority.value=part.name;
          priority.onchange();
        }
      };
      entry.button=button;
      list.append(button);
    }
    errors.hidden=!group.rejected.length;
    for(const {letter,message} of group.rejected){
      const row=document.createElement('p');
      row.textContent=letter+' · '+message;
      errors.querySelector('div').append(row);
    }
    view.value='angle';
    draw();
    detail.textContent='Toca un boceto para comprobar sus medidas. Vista de geometría sin texturas.';
  }
  function update(show,ready){
    root.hidden=!show;
    process.disabled=!ready;
    board.hidden=!show||!group||!quality();
    resume.hidden=!show||!saved||!quality();
    resume.disabled=!ready;
    help.hidden=!quality()||!board.hidden;
    load.disabled=!ready||!choice;
    leave.disabled=view.disabled=priority.disabled=direction.disabled=!ready;
    for(const item of group?.valid??[])item.button.disabled=!ready;
    if(!board.hidden){
      const cost=group.usage?.output?format(group.usage.output)+' tokens de salida '+(group.usage.calls>1?'acumulados':'en los bocetos')+'. ':'';
      const custom=choice?.priority||choice?.direction?.trim()?', sus medidas y tus indicaciones':' y sus medidas';
      send.textContent=cost+(choice?'El acabado envía tu idea, el boceto '+choice.letter+custom+'. Sin imagen.':'El acabado es opcional.');
    }
  }
  resume.onclick=()=>{
    if(!saved||resume.disabled)return;
    group=saved;
    saved=undefined;
    choose(undefined);
    board.scrollIntoView({block:'nearest'});
  };
  fine.ontoggle=view.onchange=draw;
  priority.onchange=()=>{
    if(!choice||priority.disabled)return;
    choice.priority=priority.value||undefined;
    draw();
    announce();
  };
  direction.oninput=()=>{
    if(!choice||direction.disabled)return;
    if(resemblesSecret(direction.value)){
      direction.value='';
      direction.setCustomValidity(keyHint);
      direction.reportValidity();
    }else direction.setCustomValidity('');
    choice.direction=direction.value;
    announce();
  };
  process.onchange=leave.onclick=()=>{reset();changed();};
  load.onclick=()=>{ if(choice&&!load.disabled)open(choice); };
  return {
    quality,reset,present,update,account,
    keep(){
      saved=group;
      group=choice=undefined;
      serial++;
    },
    focus(){board.scrollIntoView({block:'nearest'});},
    get batch(){return group;},
    get choice(){return choice;},
    get token(){return choice?'text:finish:'+choice.letter+':'+serial:'text:sketches:'+serial;},
  };
}
