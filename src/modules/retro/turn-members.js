import { targetPath } from './assembly.js';
import { numberLocale } from '../shared/english.js';

const names={box:'Bloque',cylinder:'Cilindro',lathe:'Perfil',sphere:'Esfera',ring:'Aro',
  pipe:'Tubo',beam:'Barra',extrude:'Contorno'};
const metres=y=>y.toLocaleString(numberLocale(),{maximumFractionDigits:3})+' m';

// Expose the immediate members of the selected definition. The source
// can be partially edited, so only build a bounded list of valid rows.
export function mountTurnMembers(root,parse,write,message,busy){
  const summary=document.createElement('summary');
  const help=document.createElement('p');
  help.textContent='Desmarca las piezas que deban quedarse quietas, como un pedestal. Y indica la altura local. Después aplica el plano.';
  const list=document.createElement('div');
  root.append(summary,help,list);
  function members(plan){
    const rows=plan.items;
    const label=plan.slide?.part??plan.swing?.pivot;
    if(!Array.isArray(rows)||rows.length>80||!rows.every(r=>r&&typeof r==='object')||
      !label||typeof label!=='string')return [];
    const pivot=targetPath(rows,label)?.at(-1);
    if(pivot?.kind!=='copy'||typeof pivot.of!=='string'||!pivot.of)return [];
    return rows.flatMap((row,index)=>row.def===pivot.of?[{row,index}]:[]);
  }
  function count(rows,plan){
    const moving=rows.filter(({row})=>!row.fixed).length;
    summary.textContent=(plan.slide?'Piezas que se desplazan · ':'Piezas que giran · ')+moving+' de '+rows.length;
  }
  list.onchange=event=>{
    event.stopPropagation();
    const input=event.target;
    if(!(input instanceof HTMLInputElement))return;
    const restore=()=>{input.checked=!input.checked;};
    if(busy())return restore();
    try{
      const args=parse(),rows=members(args);
      const item=rows.find(m=>m.index===Number(input.dataset.item));
      if(!item)throw Error('Elige de nuevo el pivote.');
      if(input.checked)delete item.row.fixed;
      else item.row.fixed=true;
      if(rows.every(({row})=>row.fixed)){
        message.textContent='Deja al menos una pieza móvil o selecciona «Sin movimiento».';
        return restore();
      }
      write(args);
      count(rows,args);
      message.textContent='Pulsa «Aplicar en local» para probar la distribución del movimiento.';
    }catch{
      restore();
      message.textContent='Corrige primero el plano y elige de nuevo el pivote.';
    }
  };
  return plan=>{
    const rows=members(plan);
    root.hidden=rows.length<2&&!rows.some(({row})=>row.fixed);
    list.replaceChildren();
    if(root.hidden)return;
    count(rows,plan);
    for(const [i,{row,index}] of rows.entries()){
      const line=document.createElement('label'),input=document.createElement('input');
      input.type='checkbox';
      input.checked=!row.fixed;
      input.dataset.item=String(index);
      const title=document.createElement('span'),height=document.createElement('small');
      const kind=typeof row.kind==='string'&&Object.hasOwn(names,row.kind)?names[row.kind]:'Pieza';
      const label=typeof row.label==='string'?row.label:typeof row.of==='string'?row.of:kind+' '+(i+1);
      title.textContent=label+(row.repeat>1?' × '+row.repeat:'');
      height.textContent='Y '+metres(Number.isFinite(row.y)?row.y:0);
      line.append(input,title,height);
      list.append(line);
    }
  };
}
