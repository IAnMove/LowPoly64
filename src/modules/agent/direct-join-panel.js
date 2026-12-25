import { gripSuggestion } from './direct-grip.js';
import { linkStatement, linkTargets, prepareJoin } from './direct-join.js';
import { numberLocale } from '../shared/english.js';

const row=id=>`
  <div class="ai-join-row">
    <button type="button" data-pick="${id}" aria-label="Marcar ${id} en la imagen">${id}</button>
    <select data-join-part="${id}" aria-label="Pieza ${id}"></select>
    <select data-join-end="${id}" aria-label="Anclaje ${id}">
      <option value="center">Centro</option>
      <option value="base">Base</option>
      <option value="tip">Punta</option>
    </select>
  </div>`;

export const joinControls=`
  <section class="ai-join-panel" hidden aria-labelledby="ai-join-title">
    <div class="ai-key-info">
      <strong id="ai-join-title">Unir piezas · 0 tokens</strong>
      <button type="button" data-cancel-join>Cancelar</button>
    </div>
    <button type="button" class="ai-join-photo" aria-label="Elegir piezas en la vista 3D">
      <img alt="Vista local del montaje" data-join-preview>
      <i aria-hidden="true" hidden></i>
      <span class="pin-a" aria-hidden="true" hidden>A</span>
      <span class="pin-b" aria-hidden="true" hidden>B</span>
    </button>
    <p data-join-guide aria-live="polite"></p>
    <div data-join-suggestions hidden></div>
    ${row('A')}${row('B')}
    <div class="ai-join-style">
      <label>Unión<select data-join-kind></select></label>
      <label>Grosor (m)<input type="number" step="any" min="0.01" max="100" inputmode="decimal" data-join-width></label>
      <label>Color<input type="color" data-join-color></label>
    </div>
    <div class="ai-join-style ai-fold" hidden>
      <label>Eje<select data-fold-axis><option>z</option><option>x</option><option>y</option></select></label>
      <label>Ángulo (°)<input type="number" step="1" min="-90" max="90" data-fold-angle></label>
      <label>Duración (s)<input type="number" step="0.5" min="1" max="10" inputmode="decimal" data-fold-seconds></label>
    </div>
    <p data-join-error role="alert"></p>
    <button type="button" data-apply-join disabled>Unir en local</button>
    <details><summary>Ver instrucción</summary><pre></pre></details>
  </section>`;

export function mountJoin(el,apply,close) {
  const panel=el('.ai-join-panel');
  const get=selector=>panel.querySelector(selector);
  const image=get('img'), button=get('.ai-join-photo'), segment=get('i');
  const guide=get('[data-join-guide]'), error=get('[data-join-error]'), code=get('pre');
  const suggestions=get('[data-join-suggestions]');
  const submit=get('[data-apply-join]'), kind=get('[data-join-kind]');
  const foldBox=get('.ai-fold'),axis=get('[data-fold-axis]'),angle=get('[data-fold-angle]'),seconds=get('[data-fold-seconds]');
  const color=get('[data-join-color]'), width=get('[data-join-width]');
  const rows=[...panel.querySelectorAll('.ai-join-row')].map((row,i)=>({
    pick:row.querySelector('button'), part:row.querySelector('[data-join-part]'),
    end:row.querySelector('[data-join-end]'), pin:button.querySelectorAll('span')[i],
  }));
  let base,picker,options,active=0,custom=false;

  function draw() {
    segment.hidden=true;
    if (!base) return;
    const rect=image.getBoundingClientRect(), box=button.getBoundingClientRect();
    const points=rows.map(({part,end,pin})=>{
      const xy=picker?.project(part.value,end.value);
      pin.hidden=!xy || !rect.width;
      if (pin.hidden) return;
      const x=rect.left-box.left+xy[0]*rect.width, y=rect.top-box.top+xy[1]*rect.height;
      pin.style.left=x+'px';
      pin.style.top=y+'px';
      return {x,y};
    });
    if (points.every(Boolean)) {
      const [a,b]=points;
      segment.hidden=false;
      segment.style.left=a.x+'px';
      segment.style.top=a.y+'px';
      segment.style.width=Math.hypot(b.x-a.x,b.y-a.y)+'px';
      segment.style.transform='rotate('+Math.atan2(b.y-a.y,b.x-a.x)+'rad)';
    }
  }
  new ResizeObserver(draw).observe(image);
  image.onload=draw;

  const spec=()=>({
    a:rows[0].part.value,b:rows[1].part.value,from:rows[0].end.value,to:rows[1].end.value,
    reuse:kind.value.startsWith('reuse:')?kind.value.slice(6):null,shape:kind.value,
    width:width.valueAsNumber,color:color.value,
    axis:axis.value,angle:angle.valueAsNumber,seconds:seconds.valueAsNumber,
  });

  function refresh() {
    if (!base) return;
    const {a,b,reuse,shape}=spec();
    const ring=shape==='around',fold=shape==='fold',seat=shape==='contact';
    const group=fold && options.folds.find(g=>g.arm===a && g.pivot===b);
    foldBox.hidden=!fold;
    const single=options.targets.get(a)?.part;
    if (!custom && single) {
      if (/^#[0-9a-f]{6}$/i.test(single.color)) color.value=single.color;
      if (single.size) width.value=Math.min(1,Math.max(.01,Math.round(25*Math.min(...single.size))/100));
    }
    width.parentElement.hidden=color.parentElement.hidden=ring || fold || seat || Boolean(reuse);
    submit.textContent=seat?'Aplicar contacto':fold?'Aplicar giro en local':ring?'Cambiar centro de la serie':reuse?'Recolocar '+reuse:'Unir en local';
    error.textContent=code.textContent='';
    submit.disabled=true;
    for (const [i,{pick,part,end}] of rows.entries()) {
      pick.setAttribute('aria-pressed',String(i===active));
      end.disabled=ring || fold || seat || Boolean(options.targets.get(part.value)?.part.use);
      if (end.disabled) end.value='center';
    }
    const selected=rows[active].pick.textContent;
    guide.textContent=ring?'A es una pieza de la serie. Las copias girarán juntas alrededor de B.':
      !picker?'Elige las dos piezas en las listas.':
      !a || !b ? 'Marca '+selected+' en la imagen o elige una pieza en la lista.' :
      'Puedes cambiar '+selected+' en la imagen. Base y punta siguen la inclinación de cada pieza.';
    if (fold) guide.textContent=group ?
      'Pivote fijo · '+b+'. Giran juntos '+group.moving.join(', ')+'. Pulsa «Probar movimiento» tras aplicar el giro.' :
      'A es la varilla o viga y B, el pivote fijo. Puedes elegir una de las articulaciones sugeridas.';
    if(seat) {
      const pair=options.contacts.get(single?.name);
      const cm=n=>(100*n).toLocaleString(numberLocale(),{maximumSignificantDigits:3})+' cm';
      guide.textContent=pair && pair.b===b ?
        'Hueco indicado de '+cm(pair.declared)+'. Las superficies están a '+cm(pair.measured)+'. '+
        (pair.shifts.length>1?'Se moverán ambas copias.':'Solo se moverá '+pair.name+'.') :
        'Elige una pieza con hueco y el soporte que indica su plano.';
    }
    if (a && b) {
      try {
        code.textContent=linkStatement(options,spec()).line;
        submit.disabled=false;
      } catch (issue) { error.textContent=issue.message; }
    }
    draw();
  }
  function select(index,id) {
    if (!base || !options.targets.has(id)) return;
    rows[index].part.value=id;
    active=1-index;
    refresh();
  }
  button.onclick=event=>{
    if (!picker) return;
    const r=image.getBoundingClientRect();
    const x=event.detail?(event.clientX-r.left)/r.width:.5;
    const y=event.detail?(event.clientY-r.top)/r.height:.5;
    const id=x>=0 && x<=1 && y>=0 && y<=1 && picker(x,y);
    if (id) select(active,id);
    else guide.textContent='Pulsa sobre una pieza visible o usa las listas.';
  };
  for (const [i,{part,pick,end}] of rows.entries()) {
    pick.onclick=()=>{ active=i; refresh(); };
    part.onchange=()=>{
      if (part.value) select(i,part.value);
      else { active=i; refresh(); }
    };
    end.onchange=refresh;
  }
  kind.onchange=refresh;
  axis.onchange=angle.oninput=seconds.oninput=refresh;
  width.oninput=color.oninput=()=>{ custom=true; refresh(); };
  get('[data-cancel-join]').onclick=close;
  submit.onclick=()=>{
    if (!base || submit.disabled) return;
    try {
      const prepared=prepareJoin(base,spec());
      apply(prepared);
    } catch (issue) {
      error.textContent=issue.message;
    }
  };
  return {
    open(current,shot,pick) {
      base=current;
      options=linkTargets(base);
      picker=pick;
      active=0;
      custom=false;
      for (const {part,end} of rows) {
        part.replaceChildren(new Option('Elegir pieza',''),
          ...[...options.targets].map(([id,{label}])=>new Option(label,id)));
        end.value='center';
      }
      kind.replaceChildren(new Option('Nueva varilla','rod'),new Option('Nueva viga','beam'),
        ...[...options.links.keys()].map(id=>new Option('Reutilizar '+id,'reuse:'+id)),
        ...(options.contacts.size?[new Option('Apoyar A en B','contact')]:[]),
        ...(options.groups.size?[new Option('Centrar serie en B','around')]:[]),
        ...(options.folds.length?[new Option('Girar A sobre B','fold')]:[]));
      axis.value='z';
      angle.value='-30';
      seconds.value='3';
      const grip=gripSuggestion(base,options);
      suggestions.hidden=!grip && !options.tips.length && !options.folds.length && !options.contacts.size;
      suggestions.replaceChildren();
      if(grip) {
        const choice=document.createElement('button');
        choice.type='button';
        choice.dataset.holdProp='';
        choice.textContent='Sujetar '+grip.prop+' con '+grip.hand;
        choice.onclick=()=>{
          rows[0].part.value=grip.a;
          rows[0].end.value=grip.from;
          rows[1].part.value=grip.b;
          rows[1].end.value=grip.to;
          kind.value='reuse:'+grip.reuse;
          active=grip.a===grip.hand?0:1;
          refresh();
          guide.textContent='Revisa la línea entre la mano y el accesorio. Puedes elegir otra mano antes de recolocar '+grip.reuse+'.';
        };
        suggestions.append(choice);
      }
      for(const {a,b,name} of options.contacts.values()) {
        const choice=document.createElement('button');
        choice.type='button';
        choice.dataset.seat=name;
        choice.textContent='Apoyar '+name+' en '+b;
        choice.onclick=()=>{
          rows[0].part.value=a;
          rows[1].part.value=b;
          active=0;
          kind.value='contact';
          refresh();
        };
        suggestions.append(choice);
      }
      suggestions.append(...options.tips.map(({name,target})=>{
        const choice=document.createElement('button');
        choice.type='button';
        choice.textContent='Centrar '+name+' en '+target;
        choice.onclick=()=>{
          rows[0].part.value=name+'@1';
          rows[1].part.value=target;
          active=1;
          kind.value='around';
          refresh();
        };
        return choice;
      }),...options.folds.slice(0,4).map(group=>{
        const choice=document.createElement('button');
        choice.type='button';
        choice.textContent='Articular '+group.arm+' sobre '+group.pivot;
        choice.onclick=()=>{
          rows[0].part.value=group.arm;
          rows[1].part.value=group.pivot;
          active=1;
          kind.value='fold';
          axis.value=group.axis;
          refresh();
        };
        return choice;
      }));
      width.value='0.05';
      color.value='#80baa4';
      panel.hidden=false;
      image.src=shot;
      refresh();
      panel.scrollIntoView({block:'start'});
    },
    close() {
      base=options=picker=null;
      suggestions.replaceChildren();
      image.removeAttribute('src');
      panel.hidden=true;
      code.textContent=error.textContent='';
      get('details').open=false;
    },
  };
}
