import { inspectStage, pose } from './studio.js';
import { binary } from '../game-demo/stage.js';
import { drawingReview } from './diagnostics.js';
import { drawingVersion } from '../../src/modules/agent/drawing-benchmark.js';

const $=id=>document.getElementById(id);
const {version,groups,interruptions}=JSON.parse($('data').textContent);
$('data').remove();
const spanish=new Intl.NumberFormat('es-ES',{useGrouping:'always'});
const count=n=>n==null?'—':spanish.format(n);
const seconds=ms=>ms==null?'—':(ms/1000).toLocaleString('es-ES',{maximumFractionDigits:1,minimumFractionDigits:1})+' s';
const effort={minimal:'Mínimo',low:'Bajo',medium:'Medio',high:'Alto',xhigh:'Muy alto',max:'Máximo',off:'Desactivación solicitada',none:'Sin razonamiento',default:'Por defecto'};
const main=groups.slice(0,2);
const pairs=[main];
$('pairing').add(new Option('Ajustes de la votación','0'));
for(const [id,title] of Object.entries(effort)) {
  const match=main.map(g=>groups.find(entry=>!entry.correction&&entry.side===g.side&&entry.effort===id));
  if(!match.every(Boolean)||match.every((entry,i)=>entry===main[i]))continue;
  $('pairing').add(new Option('Ambos · '+title.toLowerCase(),String(pairs.length)));
  pairs.push(match);
}
$('pairing').onchange=draw;
const modelName=model=>model==='deepseek-v4.1-flash'?'DeepSeek V4.1 Flash':model==='muse-glimmer-1.5'?'Muse Glimmer 1.5':model;
const art=value=>value==='ps2plus'?'PS2+':value.toUpperCase();
const jobs=new Map(main.flatMap(g=>g.rows).map(row=>[row.item.id,row.item]));
const shared=[...jobs.values()].filter(item=>!item.side&&!item.reserve);
const paired=shared.filter(item=>main.every(g=>g.rows.some(row=>row.item.id===item.id)));
const rounds=shared.map(item=>({name:item.title,brief:item.brief,items:[item,item]}));
for(const [key,title,brief] of [
  ['side','Estilo libre','Cada modelo recibió un encargo distinto. Estos resultados no puntúan.'],
  ['reserve','Prueba adicional',''],
]) {
  const special=main.map(g=>g.rows.find(r=>r.item[key])?.item);
  if(special.some(Boolean)){
    const item=special.find(Boolean);
    rounds.push({name:key==='reserve'?item.title:title,brief:brief||item.brief,items:special,extra:key});
  }
}
const follow=groups.filter(g=>g.correction);
const corrections=[...new Map(follow.flatMap(g=>g.rows).map(row=>[row.item.id,row.item])).values()];
for(const item of corrections) {
  rounds.push({name:'Segunda vuelta · '+item.title,
    brief:'Un intento adicional para corregir su propio programa en un máximo de ocho líneas. Se conserva el resultado del primer intento.',
    extra:'fix',items:[item,item],groups:main.map(group=>follow.find(g=>g.side===group.side&&g.rows.some(r=>r.item.id===item.id)))});
}
let current=0,revealed=false,stage,playing=true,active;
const flips=crypto.getRandomValues(new Uint8Array(rounds.length));
const votes=new Map(),ratings=new Map();
const letters=['A','B'];
const el=(tag,text,klass)=>{
  const node=document.createElement(tag);
  if(klass)node.className=klass;
  if(text!=null)node.textContent=text;
  return node;
};
const button=(text,action,klass)=>{
  const b=el('button',text,klass);
  b.type='button';
  b.onclick=action;
  return b;
};
const badge=(row)=>row.ok?'Automático':row.suggestion?'Con una elección':row.result.error==='LENGTH'?'Límite agotado':
  row.result.error==='TRANSPORT_OR_JSON'?'Sin respuesta útil':row.result.error?'Sin plano':'No compila';
const errors={UNSUPPORTED_FINISH:'El proveedor devolvió un estado de cierre incompatible con el editor.',INVALID_EDIT:'La corrección no se pudo aplicar.',LENGTH:'Se agotaron los tokens disponibles.',TIMEOUT:'Tiempo de espera agotado.',
  TRANSPORT_OR_JSON:'La conexión falló o se recibió un cuerpo ilegible. Se desconoce el consumo.',
  PRIVATE_OUTPUT:'Se descartó la respuesta por privacidad.',EMPTY:'No se recibió un plano.',TOO_LONG:'La respuesta supera el límite local.'};
const issue=row=>errors[row.problem]||row.problem||'';
const geometry={MESH_GAP:'Hay un hueco entre superficies que deberían tocarse.',DISCONNECTED:'Hay piezas separadas del cuerpo principal.',COINCIDENT:'Varias piezas ocupan la misma posición.'};
const warnings=row=>row.warnings.map(code=>(geometry[code]??'Revisar el montaje.')+' ('+code+')').join(' ');
function save(data,name,type) {
  const url=URL.createObjectURL(new Blob([data],{type}));
  const link=el('a');link.download=name;link.href=url;link.click();
  setTimeout(()=>URL.revokeObjectURL(url),2000);
}

function showDownloads(group,row) {
  const choices=el('div',null,'controls');
  const name=group.folder+'-'+row.item.id+(row.suggestion?'-con-ayuda':'');
  if(row.glb)choices.append(button('GLB ↓',()=>save(binary(row.glb),name+'.glb','model/gltf-binary')));
  if(row.editable)choices.append(button('Plano ↓',()=>save(JSON.stringify(row.editable,null,2),name+'.json','application/json')));
  if(row.result.content)choices.append(button('Original ↓',()=>save(row.result.content,group.folder+'-'+row.item.id+'.txt','text/plain')));
  return choices;
}

function details(title) {
  const body=$('detailsBody');
  body.replaceChildren();
  $('detailsTitle').textContent=title;
  if(!$('details').open)$('details').showModal();
  $('details').scrollTop=0;
  return body;
}

function info(group,row,back=false) {
  const body=details(modelName(group.model)+' · '+row.item.title);
  if(back)body.append(button('← Resultados',ranking));
  body.append(el('p',row.item.brief));
  body.append(el('p','Qué comprobar · '+row.item.criteria.join(' / ')));
  if(group.correction)body.append(el('p','Segunda vuelta · Se envió al modelo su propio programa, los errores de montaje y una guía de sintaxis. Aquí se mide solo esta segunda petición.'));
  const {result:r}=row;
  body.append(el('h3',badge(row)+' · '+seconds(r.ms)));
  body.append(el('p',(group.recording?'Grabación '+group.recording.toUpperCase()+' · ':'')+new Date(r.stamp).toLocaleString('es-ES',{timeZone:'UTC'})+' UTC'));
  if(row.problem)body.append(el('p',issue(row)));
  if(row.suggestion)body.append(el('p','Vista asistida · '+row.suggestion+'. Esta vista queda fuera de los aciertos automáticos.'));
  if(row.drawing){
    const {strokes,points,mirrors,contacts,relief,visibility}=row.drawing;
    body.append(el('p','Geometría desde cero · '+strokes+' trazos · '+points+' puntos de control · '+mirrors+' reflejos.'));
    body.append(el('p','Ajustes de posición · '+contacts.length+' por contacto · '+relief.length+' por visibilidad.'));
    if(visibility?.hidden.length)body.append(el('p','Sin ver en ocho proyecciones · '+visibility.hidden.join(', ')));
  }
  if(row.stats){
    const s=row.stats;
    body.append(el('p',[count(s.triangles)+' triángulos',s.parts?s.parts+' piezas':s.items?s.items+' filas':'Retrato paramétrico',
      s.clips+' clips',count(s.bytes)+' bytes'].join(' · ')));
  }
  body.append(el('p','Tokens · límite de salida '+count(row.payload.max_tokens)+' · entrada '+count(r.tokens?.input)+' · salida '+count(r.tokens?.output)+' · razonamiento incluido '+count(r.tokens?.reasoning)+' · entrada en caché '+count(r.tokens?.cached)));
  if(r.tokens?.reasoning>r.tokens?.output)
    body.append(el('p','El proveedor informó más razonamiento que salida total. Se conservan las cifras originales.'));
  body.append(el('p','Modelo solicitado · '+group.model+' · '+effort[group.effort]+(r.returnedModel?' · devuelto '+r.returnedModel:'')));
  const format=[row.rawJSON==null?'':'JSON estricto '+(row.rawJSON?'sí':'no'),
    row.rawProgram==null?'':'programa sin normalizar '+(row.rawProgram?'válido':'inválido')].filter(Boolean).join(' · ');
  if(format)body.append(el('p',format));
  if(row.edits.length) {
    body.append(el('h3','Ajustes de Retrovisor'));
    const ul=el('ul');
    for(const text of row.edits)ul.append(el('li',text));
    body.append(ul);
  }
  if(row.warnings.length)body.append(el('p','Avisos geométricos · '+warnings(row)));
  body.append(showDownloads(group,row));
  if(row.poster)body.append(button('Examinar en 3D',()=>{
    $('details').close();openView(row,modelName(group.model));
  }));
  if(r.content){
    const raw=el('details');
    raw.append(el('summary','Respuesta original del modelo'),el('pre',r.content));body.append(raw);
  }
  const audit=el('details');
  audit.append(el('summary','Instrucciones enviadas y huellas SHA-256'),
    el('small','Petición sin identificador del modelo · '+r.hash),el('pre',JSON.stringify(row.payload,null,2)));
  if(r.contentHash)audit.append(el('p','Respuesta · '+r.contentHash));
  if(row.stats)audit.append(el('p','GLB · '+row.stats.sha256));
  body.append(audit);
}

function table(headers,rows) {
  const scroll=el('div',null,'scroller');
  const grid=el('table'),title=el('tr');
  for(const heading of headers)title.append(el('th',heading));
  const head=el('thead');head.append(title);grid.append(head);
  const body=el('tbody');
  for(const values of rows) {
    const tr=el('tr');
    for(const value of values) {
      const col=el('td');
      if(value instanceof Node)col.append(value);else col.textContent=value;
      tr.append(col);
    }
    body.append(tr);
  }
  grid.append(body);scroll.append(grid);return scroll;
}

function totals() {
  const tally=[0,0,0,0];
  for(const [index,vote]of votes)if(!rounds[index].extra)tally[vote]++;
  return tally;
}
function review(item,index,side) {
  return ratings.get(item.id+'/'+index+'/'+side)??null;
}

function criteria(item,sides) {
  const panel=$('rubric');
  panel.hidden=!paired.includes(item);
  if(panel.hidden)return;
  $('markTitle').textContent=revealed?'Consultar mis valoraciones':'Valorar cada requisito · opcional';
  const rows=item.criteria.map((criterion,index)=>[criterion,...sides.map((side,j)=>{
    const choice=el('select'),key=item.id+'/'+index+'/'+side;
    choice.setAttribute('aria-label',criterion+' · '+letters[j]);
    for(const [k,text] of [['','—'],['yes','Sí'],['no','No']])choice.add(new Option(text,k));
    choice.value=review(item,index,side)??'';
    choice.dataset.value=choice.value;
    choice.disabled=revealed;
    choice.onchange=()=>{
      if(revealed)return;
      if(choice.value)ratings.set(key,choice.value);else ratings.delete(key);
      choice.dataset.value=choice.value;
    };
    return choice;
  })]);
  $('ratings').replaceChildren(table(['¿Se cumple?',...letters],rows),
    el('p','El guion deja el criterio sin puntuar. Estas valoraciones son independientes de tu voto.'));
}

function diagnostics() {
  return main.map((group,side)=>({model:group.model,side:group.side,effort:group.effort,
    ...drawingReview(group.rows,(item,i)=>review(item,i,side))}));
}

function showDiagnostics(body) {
  const labels={object:'Objetos',actor:'Personajes',set:'Escenas'};
  const states={unbuilt:'Sin montaje',unrated:'Sin valorar',failed:'No',passed:'Sí'};
  const groups=diagnostics();
  const byModel=group=>modelName(group.model)+' · '+effort[group.effort];
  body.append(el('h3','Qué hace bien cada modelo'));
  body.append(table(['Modelo','Perfil','Montajes','Sin ajustes','Sí','No','Sin valorar'],
    groups.flatMap(group=>group.profiles.map(r=>[byModel(group),labels[r.profile],r.built+'/'+r.attempts,r.unedited,r.yes,r.no,r.unrated]))));
  body.append(el('p','Las tres últimas columnas cuentan los requisitos visuales de los montajes válidos. Si el montaje falla, queda registrado en la columna de montajes.'));
  if(!groups[0].changes.length)return;
  body.append(el('h3','¿Respetó el cambio en las dos versiones?'));
  body.append(table(['Prueba',...groups.map(byModel)],groups[0].changes.map((change,i)=>[
    change.skill,...groups.map(g=>states[g.changes[i].status]),
  ])));
  body.append(el('p','Para superar cada pareja deben cumplirse los requisitos que cambian en las dos vistas frontales. Puedes girar las piezas para confirmar los huecos y los contactos.'));
}

function ballot() {
  const results=paired.map(item=>{
    const index=rounds.findIndex(r=>r.items[0]===item);
    const vote=votes.get(index);
    const models=main.map((group,side)=>{
      const row=group.rows.find(r=>r.item.id===item.id);
      return {model:group.model,effort:group.effort,side:group.side,maxTokens:row.payload.max_tokens,shownAs:letters[order(index).indexOf(side)],request:row.result.hash,
        response:row.result.contentHash??null,glb:row.stats?.sha256??null,
        criteria:item.criteria.map((criterion,i)=>({criterion,value:review(item,i,side)}))};
    });
    return {id:item.id,chosenSide:['a','b','tie','neither'][vote]??null,models};
  });
  return {version,results,...(version===drawingVersion?{diagnostics:diagnostics()}:{})};
}

function ranking() {
  if(!revealed) {
    const body=details('Votación a ciegas');
    body.append(el('p','Has votado en '+votes.size+' de '+paired.length+' retos comunes. Puedes ver los resultados sin completar la votación.'));
    body.append(button('Revelar resultados',()=>{reveal();ranking();},'solid'));
    return;
  }
  const body=details('Resultados · '+version.toUpperCase());
  if(paired.length!==shared.length)body.append(el('p','Series parciales. Se puede votar en '+paired.length+' de '+shared.length+' retos. Los totales de cada serie usan únicamente sus intentos disponibles.'));
  const votesByModel=totals();
  body.append(el('h3','Tu elección'));
  body.append(el('p',main.map((g,i)=>modelName(g.model)+' '+votesByModel[i]).join(' · ')+' · Empate '+votesByModel[2]+' · Ninguno '+votesByModel[3]));
  if(ratings.size) {
    body.append(el('h3','Requisitos que has marcado'));
    body.append(table(['Modelo','Sí','No','Sin valorar'],main.map((g,side)=>{
      const marks=paired.flatMap(item=>item.criteria.map((_,i)=>review(item,i,side)));
      return [modelName(g.model),...['yes','no',null].map(value=>marks.filter(v=>v===value).length)];
    })));
  }
  if(votes.size||ratings.size)body.append(button('Descargar mis votos',()=>save(
    JSON.stringify(ballot(),null,2),version+'-votos.json','application/json')));
  if(version===drawingVersion)showDiagnostics(body);
  body.append(el('h3','Retos comunes'));
  body.append(table(['Modelo','Ajuste','Automáticos','Con avisos¹','Asistidos','Sin datos²','Mediana','Entrada','Salida'],
    groups.filter(g=>!g.correction).map(group=>{
      const s=group.stats;
      return [modelName(group.model),effort[group.effort],s.built+'/'+s.count,s.warnings,s.assisted,s.unavailable,seconds(s.median),
        count(s.input)+(s.completeUsage<s.count?'*':''),count(s.output)+(s.completeUsage<s.count?'*':'')];
    })));
  body.append(el('p','Cada serie tiene un solo intento de generación por reto. La galería abre con las dos primeras filas. Los fallos de conexión quedan separados en el registro.'));
  if(main.some(g=>g.recording))body.append(el('p','Las grabaciones RV-01 son pruebas de desarrollo. Se usaron para mejorar el lector de planos y elegir los ajustes de cada modelo. El guardacostas se pidió después. Las respuestas originales se conservan en las fichas.'));
  body.append(el('p','Un automático requiere un plano válido tras las correcciones locales y una exportación 3D. Un asistido muestra una opción del editor que hay que confirmar. Ninguna de las dos cifras mide parecido ni calidad visual.'));
  const fixes=main.map(g=>{
    const changed=g.rows.filter(r=>!r.item.side&&!r.item.reserve&&r.ok&&r.edits.length>0).length;
    return modelName(g.model)+' '+changed+' de '+g.stats.built;
  });
  body.append(el('p','Montajes automáticos con ajustes de Retrovisor · '+fixes.join(' / ')+'. Consulta las fichas para ver cada cambio.'));
  body.append(el('p','¹ Montajes automáticos con avisos geométricos. ² Peticiones interrumpidas o sin cuerpo legible. * Consumo parcial. La mediana solo incluye respuestas con contenido terminado. El razonamiento ya forma parte de la salida. Los tokenizadores y el hardware varían.'));
  body.append(el('p','El modo bajo solicita reasoning_effort=low. La desactivación envía thinking.type=disabled. El servidor puede ignorar ese parámetro. Un guion indica que el proveedor no informó el dato.'));
  body.append(el('p',version===drawingVersion
    ? 'RV-02 · Desde cero. Cada modelo dibuja formas y colores. Retrovisor genera las mallas y aplica el acabado. Los personajes mantienen una pose fija y las escenas son dioramas.'
    : 'El modelo escribe las piezas o el diseño de escena. En retratos decide los parámetros de una base humana compartida. Retrovisor construye las mallas, pinta las superficies y aplica la cámara. Las imágenes proceden del motor 3D.'));
  for(const group of groups){
    body.append(el('h3',modelName(group.model)+' · '+effort[group.effort]+(group.correction?' · Segunda vuelta':'')+(group.recording?' · Grabación '+group.recording.toUpperCase():'')));
    body.append(table(['Encargo','Estado','Tiempo','Salida','Ajustes',''],group.rows.map(r=>[
      r.item.title,badge(r),seconds(r.result.ms),count(r.result.tokens?.output),r.edits.length,button('Ficha',()=>info(group,r,true)),
    ])));
  }
  if(interruptions?.length) {
    body.append(el('h3','Intentos de conexión adicionales'));
    body.append(el('p','No devolvieron un plano. Se conserva cada incidencia y se desconoce el consumo que el servicio no comunicó.'));
    body.append(table(['Modelo','Reto','Ajuste','Estado','Tiempo'],interruptions.map(r=>[
      modelName(r.model),r.id,effort[r.effort],r.error,seconds(r.ms),
    ])));
  }
}

async function openView(row,title) {
  const modal=$('viewer'),loading=modal.querySelector('.loading');
  $('viewTitle').textContent=title+' · '+row.item.title;
  $('play').hidden=!row.stats.clips || Boolean(row.set);
  $('front').hidden=$('profile').hidden=!row.item.free;
  $('center').textContent=row.item.free?'Tres cuartos':'Centrar';
  playing=true;$('play').textContent='Pausar';
  loading.textContent='Abriendo el modelo…';loading.hidden=false;
  active=row;
  modal.showModal();
  try {
    stage??=inspectStage($('prop'),$('set'));
    stage.play(true);
    await stage.show({set:row.set,view:pose(row.item),looks:{game:{glb:row.glb}}});
    if(active===row)loading.hidden=true;
  }catch{
    loading.textContent='No se ha podido abrir WebGL. Puedes ver la captura o descargar el GLB desde la ficha.';
  }
}

function card(group,row,side,letter,control) {
  const c=el('section',null,'card'+(!control&&votes.get(current)===side?' picked':''));
  const top=el('div',null,'stripe'),name=revealed?modelName(group.model):'Versión '+letter;
  top.append(el('span',letter,'letter'),el('h3',name));
  if(revealed && row)top.append(el('span',seconds(row.result.ms),'mono'));
  const scene=el('div',null,'scene');
  if(row?.poster) {
    const img=el('img');img.src=row.poster;img.alt=row.item.title+' · '+name;
    const open=button('',()=>openView(row,name));
    open.setAttribute('aria-label','Examinar en 3D · '+name);
    open.append(el('span','Ver en 3D ↗','open'));
    scene.append(img,open);
    if(row.suggestion)scene.append(el('span','Vista asistida','warning'));
  }else{
    const panel=el('div',null,'noimage');
    panel.append(el('h3',row?badge(row):'Sin intento'),el('p',row?issue(row):'Esta serie no incluye este reto.'));
    scene.append(panel);
  }
  c.append(top,scene);
  if(row&&(revealed||row.item.side)) {
    const meta=el('div',null,'meta');
    if(row.item.side)meta.append(el('p',row.item.brief));
    if(revealed) {
      meta.append(el('p',[badge(row),row.stats?count(row.stats.triangles)+' △':'',count(row.result.tokens?.output)+' tokens de salida'].filter(Boolean).join(' · ')));
      if(row.warnings.length)meta.append(el('p',warnings(row)));
      const controls=showDownloads(group,row);
      controls.prepend(button('Ficha',()=>info(group,row)));
      meta.append(controls);
    }
    c.append(meta);
  }
  return c;
}

const order=index=>flips[index]%2?[1,0]:[0,1];
function draw(){
  const round=rounds[current];
  const items=round.items;
  const switchable=revealed&&!round.extra&&pairs.length>1;
  $('variants').hidden=!switchable;
  const control=switchable&&$('pairing').value!=='0';
  const displayed=control?pairs[Number($('pairing').value)]:(round.groups??main);
  const mode=round.extra==='fix'?'Segunda vuelta':round.extra==='side'?'Libre':round.extra?'Adicional':('Reto '+(current+1)+' / '+shared.length);
  $('step').textContent=mode+' · '+art(items.find(Boolean).art);
  $('job').textContent=round.name;
  $('request').textContent=round.brief;
  const sides=order(current);
  $('pair').replaceChildren(...sides.map((side,i)=>card(displayed[side]??main[side],
    displayed[side]?.rows.find(r=>r.item.id===items[side]?.id),side,letters[i],control)));
  $('choices').replaceChildren();
  const allow=!revealed && paired.includes(items[0]) && !round.extra;
  criteria(round.extra||control?undefined:items[0],sides);
  $('choices').hidden=!allow;
  $('label').textContent=control?'Comparación sin voto':allow?'¿Qué versión elegirías?':round.extra?'Fuera de puntuación':revealed?'Modelos revelados':'Falta un intento';
  if(allow)for(const [i,title]of ['A','B','Empate','Ninguno'].entries()){
    const pick=i<2?sides[i]:i;
    const choice=button(title,()=>{
      if(votes.get(current)===pick)votes.delete(current);else votes.set(current,pick);
      draw();
      $('choices').children[i].focus({preventScroll:true});
    });
    choice.setAttribute('aria-pressed',String(votes.get(current)===pick));
    $('choices').append(choice);
  }
  $('next').textContent=current===rounds.length-1?'Resultados →':'Siguiente →';
  $('status').textContent=control?'Mismo ajuste solicitado':revealed?'Resultados visibles':votes.size+' / '+paired.length+' votos · orden aleatorio';
  $('reveal').textContent=revealed?'Reiniciar a ciegas':'Revelar modelos';
  const review=$('comparison');review.hidden=!revealed;
  if(revealed) {
    const scores=totals();
    review.replaceChildren(el('h3','Tus votos · '+main.map((g,i)=>modelName(g.model)+' '+scores[i]).join('  /  ')),
      el('p','Montajes automáticos en los retos comunes · '+(control?displayed:main).map(g=>modelName(g.model)+' '+g.stats.built+'/'+g.stats.count).join('  /  ')),
      el('p','Abre Resultados para ver los demás ajustes, incidencias, fichas y consumo.'));
  }
  for(const [i,node]of [...$('rounds').children].entries()) {
    if(i===current)node.setAttribute('aria-current','step');else node.removeAttribute('aria-current');
    node.querySelector('i').classList.toggle('active',votes.has(i));
  }
}
function go(index) {
  if(index<0)return;
  if(index===rounds.length)return ranking();
  current=index;
  draw();
  const nav=$('rounds'),selected=nav.children[index];
  nav.scrollLeft=selected.offsetLeft-nav.offsetLeft-(nav.clientWidth-selected.clientWidth)/2;
  if(nav.getBoundingClientRect().top<0)nav.scrollIntoView({block:'start'});
}
function reveal(){
  revealed=true;
  $('subtitle').textContent='Cada ficha muestra la respuesta original, los ajustes locales y las piezas exportadas.';
  draw();
}
$('version').textContent=version.toUpperCase();
for(const [i,round]of rounds.entries()){
  const b=button('',()=>go(i));
  const short=round.extra==='fix'?'Corrección':round.extra==='side'?'Libre':
    ({sol:'Amaneceres',correo:'Correo',puerto:'Ferry',mapa:'Cartógrafa',faro:'Caracol'})[round.items[0]?.id]||round.name;
  b.title=round.name;
  b.append(el('span',String(i+1).padStart(2,'0'),'mono'),el('strong',short),el('i'));
  $('rounds').append(b);
}
$('ranking').onclick=ranking;
$('reveal').onclick=()=>{
  if(!revealed)return reveal();
  $('pairing').value='0';votes.clear();ratings.clear();$('rubric').open=false;crypto.getRandomValues(flips);revealed=false;
  $('subtitle').textContent='Vuelve a elegir. Las versiones se han mezclado de nuevo.';
  go(0);
};
$('next').onclick=()=>go(current+1);
$('viewer').onclose=()=>{active=null;stage?.close();};
$('center').onclick=()=>stage?.reset();
$('front').onclick=()=>stage?.view([0,0]);
$('profile').onclick=()=>stage?.view([Math.PI/2,0]);
$('play').onclick=()=>{playing=!playing;stage?.play(playing);$('play').textContent=playing?'Pausar':'Reproducir';};
for(const close of document.querySelectorAll('.dismiss'))close.onclick=()=>close.closest('dialog').close();
document.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.altKey||e.metaKey||e.target instanceof HTMLSelectElement||document.querySelector('dialog[open]'))return;
  if(e.key==='ArrowRight')go(current+1);
  if(e.key==='ArrowLeft')go(current-1);
  if(e.key.toLowerCase()==='a')$('choices').children[0]?.click();
  if(e.key.toLowerCase()==='b')$('choices').children[1]?.click();
});
draw();
