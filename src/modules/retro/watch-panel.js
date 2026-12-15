import { swingPivots } from './assembly.js';
import { listParts } from './isolate.js';
import { defaultWatch, watchTarget } from './watch-targets.js';
import './watch-panel.css';

function describe(args,path){
  const [,list,index]=path.split('/');
  const row=args[list]?.[Number(index)];
  return row?.name||row?.label||row?.of||
    listParts(args).find(o=>o.id===list+'-'+index)?.label||
    (list==='actors'?'Personaje ':list==='paths'?'Tramo ':'Pieza ')+(Number(index)+1);
}

function subjects(args){
  const sets=[];
  const auto=defaultWatch(args);
  if(auto.length)sets.push({label:args.watch?'Selección del plano':'Selección automática',refs:auto});
  const first=watchTarget(args,'@0');
  const withPerson=ref=>first?[ref,'@0']:[ref];
  for(const {id,label} of listParts(args)){
    const [list,n]=id.split('-');
    const index=Number(n);
    if(list==='actors'&&watchTarget(args,'@'+index))sets.push({label,refs:['@'+index]});
    if(list==='items'&&watchTarget(args,index))sets.push({label,refs:withPerson(index)});
  }
  for(const path of swingPivots(args.items,true)){
    if(path.includes('/'))sets.push({label:path,refs:withPerson(path)});
  }
  return sets;
}

function renderSubjects(root,args,result,searching=false){
  root.replaceChildren();
  const after=result.proposal?.after;
  const header=document.createElement('p');
  header.textContent=after?'Silueta visible · actual → propuesta':'Silueta visible en el plano';
  root.append(header);
  for(const [index,row] of result.current.subjects.entries()){
    const next=after?.subjects[index];
    const section=document.createElement('section');
    const name=document.createElement('strong');
    name.textContent=describe(args,row.part??row.path);
    const value=document.createElement('b');
    const show=key=>row[key]+' %'+(next?.[key]!=null?' → '+next[key]+' %':'');
    value.textContent=show('visible');
    section.append(name,value);
    const notes=[];
    if(row.inFrame<99||next?.inFrame<99)notes.push('Dentro del plano '+show('inFrame'));
    if(row.blockedBy)notes.push('Delante · '+describe(args,row.blockedBy));
    if(row.headInFrame<99||next?.headInFrame<99)notes.push('Cabeza dentro del plano '+show('headInFrame'));
    if(row.head!=null)notes.push('Cabeza visible '+show('head'));
    if(row.issues.includes('tiny')||next?.issues.includes('tiny'))notes.push('Altura en pantalla '+show('height'));
    if(row.issues.includes('outside'))notes.push('Fuera de plano');
    if(row.issues.includes('subpixel'))notes.push('Demasiado pequeño para medir');
    if(notes.length){
      const detail=document.createElement('small');
      detail.textContent=notes.join(' · ');
      section.append(detail);
    }
    root.append(section);
  }
  if(searching)return;
  const note=document.createElement('p');
  note.textContent=(result.tried===1?'Una vista comprobada. ':result.tried+' vistas comprobadas. ')+(after
    ? 'Se mantienen las piezas y las poses.'
    : result.locked?'El nuevo ángulo cambiaría el montaje. Se conserva la cámara original.':'Se conserva la cámara del plano.');
  root.append(note);
}

// Analyze a frozen copy of the JSON. A worker cannot modify the running
// editor. An edit, a different selection or a new plan cancels stale work.
export function mountWatchPanel(panel,{read,busy,aspect,commit}){
  panel.innerHTML=`
    <summary>Revisar encuadre</summary>
    <p>Comprueba qué tapa a cada protagonista en el primer fotograma. La medida estima la parte visible de la silueta que entra en cámara.</p>
    <label class="ai-part">Observar<select name="watch"></select></label>
    <p class="ai-watch-list"></p>
    <button type="button" data-measure>Medir visibilidad</button>
    <button type="button" data-stop-review hidden>Detener búsqueda</button>
    <div class="ai-watch-results" aria-live="polite"></div>
    <button type="button" data-compare hidden></button>`;
  const select=panel.querySelector('select');
  const list=panel.querySelector('.ai-watch-list');
  const run=panel.querySelector('[data-measure]');
  const stop=panel.querySelector('[data-stop-review]');
  const compare=panel.querySelector('[data-compare]');
  const output=panel.querySelector('.ai-watch-results');
  let options=[],worker,timer,choice,applying=false;
  function cancel(){
    clearTimeout(timer);
    worker?.terminate();
    worker=null;
    stop.hidden=true;
    run.disabled=false;
    run.textContent='Medir visibilidad';
  }
  function invalidate(){
    if(applying)return;
    cancel();
    choice=null;
    compare.hidden=true;
    output.replaceChildren();
  }
  function selected(){
    invalidate();
    let args;
    try{args=read();}catch{list.textContent='';return;}
    list.textContent=options[select.selectedIndex]?.refs.map(ref=>{
      const target=watchTarget(args,ref);
      return target?.detail?ref:target?describe(args,target.path):'';
    }).join(' · ')??'';
  }
  function sync(args,enabled,reset=false){
    if(applying)return;
    const value=reset?'':select.value;
    invalidate();
    options=enabled?subjects(args):[];
    panel.hidden=!options.length;
    if(reset||panel.hidden)panel.open=false;
    select.replaceChildren();
    for(const entry of options)select.add(new Option(entry.label,JSON.stringify(entry.refs)));
    select.value=value;
    if(options.length){
      if(select.selectedIndex<0)select.selectedIndex=0;
      selected();
    }
  }
  stop.onclick=()=>{
    cancel();
    const text=document.createElement('p');
    text.textContent='Búsqueda detenida. Se conserva el plano.';
    output.append(text);
  };
  select.onchange=selected;
  run.onclick=async()=>{
    if(busy()||applying)return;
    invalidate();
    let job;
    function fail(message){if(job&&worker!==job)return;cancel();output.textContent=message;}
    function heartbeat(message){
      run.textContent=message;
      clearTimeout(timer);
      timer=setTimeout(()=>fail('La búsqueda dejó de responder. Vuelve a medir la vista.'),90000);
    }
    try{
      const args=read();
      const refs=options[select.selectedIndex]?.refs;
      if(!refs)return;
      const ratio=aspect();
      job=worker=new Worker(new URL('./watch-worker.js',import.meta.url),{type:'module'});
      run.disabled=true;
      stop.hidden=false;
      heartbeat('Preparando geometría…');
      job.onerror=e=>{if(worker===job){e.preventDefault();fail('No se pudo analizar el plano en este navegador.');}};
      const {prepareView,finishView}=await import('./watch-review.js');
      if(worker!==job)return;
      const scene=prepareView(args,{refs,aspect:ratio});
      if(scene.status)return fail('No se pudo medir esta selección. Prueba con otra pieza del plano.');
      heartbeat('Midiendo siluetas…');
      job.onmessageerror=()=>fail('No se pudo leer el informe de la cámara.');
      job.onmessage=({data:reply})=>{
        if(job!==worker)return;
        if(reply.tried){
          if(reply.current)renderSubjects(output,args,reply,true);
          heartbeat('Comparando vistas · '+reply.tried);
          return;
        }
        if(JSON.stringify(read())!==JSON.stringify(args)||busy())return cancel();
        if(reply.error)return fail(reply.error);
        let data;
        try{data=finishView(args,reply.result,scene);}
        catch{return fail('No se pudo comprobar el nuevo encuadre. Se conserva el plano.');}
        if(data.status!=='measured')return fail('No se pudo medir esta selección. Prueba con otra pieza del plano.');
        cancel();
        renderSubjects(output,args,data);
        if(!data.proposal)return;
        const {position,target,fov}=data.proposal.camera;
        const next={...args,camera:[...position,...target],fov};
        delete next.hero;
        choice={before:args,after:next,applied:false,ratio};
        compare.textContent='Usar cámara propuesta';
        compare.hidden=false;
      };
      // Keep our arrays for the replay check, including any index buffers
      // shared by the editor. The worker receives a structured clone.
      job.postMessage(scene);
    }catch(e){
      fail(e instanceof SyntaxError||e.code==='VALIDATION_ERROR'?
        'Revisa el JSON del plano antes de medir.':'No se pudo preparar la vista en este navegador.');
    }
  };
  compare.onclick=async()=>{
    if(!choice||busy()||applying)return;
    const original=choice.applied?choice.after:choice.before;
    if(JSON.stringify(read())!==JSON.stringify(original)||Math.abs(aspect()-choice.ratio)>.03){
      invalidate();
      output.textContent='El plano o la ventana han cambiado. Vuelve a medir la vista.';
      return;
    }
    applying=true;
    run.disabled=compare.disabled=select.disabled=true;
    try{
      const next=choice.applied?choice.before:choice.after;
      if(await commit(next)){
        choice.applied=!choice.applied;
        compare.textContent=choice.applied?'Volver a la cámara original':'Usar cámara propuesta';
      }
    }finally{
      run.disabled=compare.disabled=select.disabled=false;
      applying=false;
    }
  };
  return {sync,invalidate};
}
