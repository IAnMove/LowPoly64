import { binary, createStage } from './stage.js';

const el = selector => document.querySelector(selector);
const read = selector => JSON.parse(el(selector).textContent);
const data = read('#data'), thumbs = read('#thumbs');
el('#data').remove();
const ids = Object.keys(data);
const grades = {ps2:'PS2', ps2plus:'PS2+', ps3:'PS3'};
const names = {ps2:'Pintura clásica', ps2plus:'Ilustrado', ps3:'Materiales PBR'};
const labels = {pieces:'Piezas', triangles:'Triángulos', meshes:'Mallas', materials:'Materiales'};
const numbers = new Intl.NumberFormat('es-ES',{useGrouping:'always'});
const status = el('#status');
const dialog = el('dialog');
const range = el('#split input');
let id = ids[0], selected='ps3', comparing=false;
let moving = !matchMedia('(prefers-reduced-motion: reduce)').matches;
let stage;
try { stage = createStage(el('canvas')); }
catch { status.textContent='Abre el visor en un navegador con WebGL 2 para ver el modelo. Puedes descargar el GLB y la receta.'; }

function pressed(button,value) { button.setAttribute('aria-pressed',String(value)); }
function motion() {
  const name = moving ? 'Pausar animación' : 'Reproducir animación';
  const player = el('#motion');
  player.setAttribute('aria-label',name);
  player.title=name;
  el('#motion use').setAttribute('href',moving ? '#i-pause' : '#i-play');
  stage?.play(moving);
}
function download(file,bytes,type) {
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob([bytes],{type}));
  link.download=file;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}
function stats(model) {
  const blocks = [];
  for (const [field,label] of Object.entries(labels)) {
    const span=document.createElement('span'), value=document.createElement('b');
    value.textContent=numbers.format(model[field]);
    span.append(value,model[field] === 1 ? label.replace(/es$|s$/,'') : label);
    blocks.push(span);
  }
  el('#stats').replaceChildren(...blocks);
}
function divider() {
  const value = Math.max(10,Math.min(90,range.valueAsNumber));
  range.value = value;
  el('#split').style.setProperty('--x',value+'%');
  stage?.divide(value/100);
}
async function refresh() {
  const model=data[id];
  const variant=model.looks[selected];
  const index=ids.indexOf(id);
  const looks = comparing ? (selected==='ps2' ? ['ps2','ps3'] : ['ps2',selected]) : [selected];
  for (const button of document.querySelectorAll('[data-id]')) pressed(button,button.dataset.id===id);
  for (const button of document.querySelectorAll('[data-look]')) pressed(button,button.dataset.look===selected);
  pressed(el('#compare'),comparing);
  el('#counter').textContent=String(index+1).padStart(2,'0')+' / '+String(ids.length).padStart(2,'0');
  el('#category').textContent=model.label;
  el('#title').textContent=model.title;
  el('#look').textContent=grades[selected]+' · '+names[selected];
  el('#author').textContent=model.source;
  el('#motion').hidden=!variant.animations;
  el('#download').title='Descargar '+model.title+' · '+grades[selected]+' ('+(variant.bytes/1e6).toFixed(2)+' MB)';
  stats(variant);
  if (!stage) return;
  document.body.dataset.ready='';
  status.hidden=false;
  status.textContent='Abriendo '+model.title+'…';
  try {
    if (!await stage.show(model,looks)) return;
    el('#split').hidden=!comparing;
    el('#leftLabel').textContent=grades[looks[0]];
    el('#rightLabel').textContent=grades[looks[1]] || '';
    divider();
    status.hidden=true;
    document.body.dataset.ready=id+'-'+selected+(comparing?'-split':'');
  } catch (error) {
    status.textContent='No se ha podido abrir este GLB. Puedes descargarlo y abrirlo en otro visor.';
    console.error(error);
  }
}

for (const [key,model] of Object.entries(data)) {
  const button = document.createElement('button');
  button.dataset.id=key;
  if (thumbs[key]) {
    const thumb = new Image();
    thumb.src=thumbs[key];
    thumb.alt='';
    button.append(thumb);
  }
  button.append(model.title);
  button.onclick=()=>{ id=key; refresh(); };
  el('#models').append(button);
}
for (const button of document.querySelectorAll('[data-look]')) {
  button.onclick=()=>{ selected=button.dataset.look; refresh(); };
}
function shift(n) { id=ids[(ids.indexOf(id)+n+ids.length)%ids.length]; refresh(); }
el('#prev').onclick=()=>shift(-1);
el('#next').onclick=()=>shift(1);
el('#compare').onclick=()=>{ comparing=!comparing; refresh(); };
range.oninput=divider;
el('#reset').onclick=()=>{ stage?.reset(); range.value=50; divider(); };
el('#motion').onclick=()=>{ moving=!moving; motion(); };
for (const key of ['light','wire']) {
  el('#'+key).onclick=event=>{
    const button=event.currentTarget;
    const value=button.getAttribute('aria-pressed')!=='true';
    pressed(button,value);
    stage?.[key](value);
  };
}
el('#source').onclick=()=>{
  const model=data[id];
  el('#model').textContent=model.title+' · '+grades[selected];
  el('#origin').textContent=model.source;
  el('#brief').textContent=model.brief;
  el('code').textContent=model.looks[selected].program;
  dialog.showModal();
  el('pre').scrollTop=0;
};
el('#recipe').onclick=()=>download(id+'-'+selected+'.txt',data[id].looks[selected].program+'\n','text/plain;charset=utf-8');
el('#download').onclick=()=>download(id+'-'+selected+'.glb',binary(data[id].looks[selected].glb),'model/gltf-binary');
document.addEventListener('keydown',event=>{
  if (dialog.open || event.target===range || event.altKey || event.metaKey || event.ctrlKey) return;
  if (event.key==='ArrowRight') shift(1);
  if (event.key==='ArrowLeft') shift(-1);
  if (event.key==='Home') stage?.reset();
});
motion();
refresh();
