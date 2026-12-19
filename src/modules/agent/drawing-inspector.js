import { drawingPreview } from '../objects/drawing-preview.js';
import { drawingRows } from '../objects/drawing-rows.js';

// Keep the construction timeline completely separate from the live scene:
// stepping through a drawing never alters undo, export or the review image.
export function drawingInspector(details,design,free,edit){
  const root=details.querySelector('[data-steps]');
  if(!root||!free.sourceRows)return;
  const lines=drawingRows(free.input.draw,[]);
  const count=design.parts.length;
  root.innerHTML=`
    <div><select aria-label="Vista del despiece">
      <option value="angle">Tres cuartos</option><option value="front">Frente</option><option value="side">Perfil</option>
    </select><button type="button" data-all>Ver todo</button></div>
    <select data-locate aria-label="Localizar una pieza dentro del modelo">
      <option value="">Ver dentro · elige una pieza</option>
    </select>
    <canvas aria-label="Despiece del dibujo. Toca una pieza o mueve el deslizador para ver su trazo."></canvas>
    <small data-cut hidden aria-live="polite"></small>
    <output></output>
    <input type="range" min="1" max="${count}" value="${count}" aria-label="Paso del montaje">
    <code aria-label="Trazos originales" tabindex="0"></code>
    <div><button type="button" aria-pressed="false" data-only>Aislar pieza</button>
    <button type="button" data-part>Editar pieza</button></div>`;
  const el=sel=>root.querySelector(sel);
  const canvas=el('canvas'),range=el('input'),view=el('select'),isolate=el('[data-only]');
  const locate=el('[data-locate]'),cut=el('[data-cut]');
  const report=free.visibility;
  const tags=new Map();
  for(const [ids,label] of [[report?.hidden,'Sin ver'],[report?.partial,'Apenas visible'],
      [report?.obscuredFromFront,'Tapada de frente']]){
    for(const id of ids??[])if(!tags.has(id))tags.set(id,label);
  }
  design.parts.map(({name},i)=>({name,i,tag:tags.get(name)}))
    .sort((a,b)=>Number(!!b.tag)-Number(!!a.tag))
    .forEach(({name,i,tag})=>{
      const option=document.createElement('option');
      option.value=String(i+1);
      option.textContent=(tag?tag+' · ':'')+name;
      locate.append(option);
    });
  let preview,ctx,image,only=false;
  function show(){
    const n=Number(range.value);
    const name=design.parts[n-1].name;
    el('output').textContent=n+' / '+count+' · '+name+' · Solo geometría';
    range.setAttribute('aria-valuetext',n+' de '+count+', '+name);
    const rows=free.sourceRows[n-1];
    const linked=Object.entries(free.anchors??{}).filter(([,p])=>p.rows.some(i=>rows.includes(i)))
      .map(([id,p])=>'@'+id+' = '+p.xyz.join(', ')+' cm');
    el('code').textContent=[...rows.map(i=>lines[i]),...linked].join('\n');
    isolate.setAttribute('aria-pressed',String(only));
    isolate.textContent=only?'Ver montaje':'Aislar pieza';
    cut.hidden=true;
    if(preview&&image){
      if(locate.value&&!only){
        const {visible,area,blocker}=preview.locate(image.data,n-1);
        const ratio=visible/area;
        const percent=visible&&ratio<.01?'menos del 1':visible<area&&ratio>.99?'más del 99':'el '+Math.round(ratio*100);
        cut.textContent=area?'Se ve '+percent+' % de su silueta desde aquí.'+
          (blocker==null?'':' Las rayas indican la zona oculta. La pieza que más tapa es «'+design.parts[blocker].name+'».'):
          'La pieza es demasiado pequeña desde aquí. Prueba otra vista.';
        cut.hidden=false;
      }else preview.paint(image.data,n,only);
      ctx.putImageData(image,0,0);
    }
  }
  function load(){
    if(!details.open){preview=image=null;return;}
    ctx=canvas.getContext('2d');
    preview=ctx&&drawingPreview(design,view.value);
    canvas.hidden=view.hidden=isolate.hidden=locate.hidden=!preview;
    if(preview){
      canvas.width=canvas.height=preview.side;
      image=ctx.createImageData(preview.side,preview.side);
    }
    show();
  }
  view.onchange=load;
  range.oninput=()=>{locate.value='';show();};
  locate.onchange=()=>{
    only=false;
    range.value=locate.value||count;
    show();
  };
  canvas.onclick=event=>{
    if(!preview)return;
    const rect=canvas.getBoundingClientRect();
    const id=preview.pick((event.clientX-rect.left)*preview.side/rect.width,(event.clientY-rect.top)*preview.side/rect.height);
    if(id>=0){range.value=id+1;if(locate.value)locate.value=range.value;show();}
  };
  isolate.onclick=()=>{only=!only;show();};
  el('[data-part]').onclick=()=>edit(false,design.parts[Number(range.value)-1].name);
  el('[data-all]').onclick=()=>{only=false;locate.value='';range.value=count;show();};
  details.ontoggle=load;
  if(details.open)load();
}
