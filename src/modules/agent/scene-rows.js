import { expandBuilds, staging } from './stage-builds.js';
import { sceneLine } from './scene-line.js';
import { primitiveSize, checkSolid, validProfileNumbers } from '../retro/solid-fields.js';
import { realmKinds } from '../retro/realm-fields.js';

const centered=['box','cylinder','cone','sphere','cloth'];
const bodies=new Set([...centered,...realmKinds,'lathe','arch','window','column','roof','sign','table','counter','bench','chair','apartment','kiosk','lamp','pine','rock','birch','oak','patch','shard']);
export const supports=new Set(['plinth','slab','arch','shelf','box','table','counter','tome','vial','column','cylinder','cone','lathe','apartment','kiosk']);
const object=o=>!!o&&typeof o==='object'&&!Array.isArray(o);
const metric=v=>Number.isFinite(v)&&v>0&&v<=110;
export const sizeOf=(o,rim=false)=>{
  let dims=primitiveSize(o);
  if(o.kind==='lathe'){
    const a=o.profile;
    if(!Array.isArray(a)||a.length<2||a.length>16||o.size||a.some((p,i)=>
      !Array.isArray(p)||p.length!==2||!p.every(Number.isFinite)||p[0]<0||
      (i===0?p[1]!==0:p[1]<a[i-1][1])))return;
    const d=2*(rim?a.at(-1)[0]:Math.max(...a.map(([r])=>r)));
    dims=[d,a.at(-1)[1],d];
  }else if(o.kind==='cone'&&rim){
    if(!Array.isArray(dims)||!Number.isFinite(o.taper)||o.taper<=0)return;
    dims=[dims[0]*o.taper,dims[1],dims[2]*o.taper];
  }
  if(!Array.isArray(dims)||dims.length!==3||!dims.every(metric)||!metric(o.scale??1))return;
  return dims.map(n=>n*(o.scale??1));
};
const round=x=>Math.round(x*1e8)/1e8;
export const bottom=o=>(o.y??0)-(centered.includes(o.kind)?sizeOf(o)[1]/2:0);

function rowAt(row,i,prev,edits){
  const fail=text=>{throw Error('Revisa /items/'+i+' · '+text);};
  let [kind,a,b,c,...rest]=row;
  const note=text=>edits.push('/items/'+i+' · '+text);
  if(kind==='stairs'){kind='steps';note('stairs → steps');}
  // A common transcription keeps XYZ in a top mount. If its redundant
  // height is exactly zero the two in-plane values are unambiguous.
  if(typeof a==='string' && a.startsWith('top:') && c===0 && Number.isFinite(rest[0]) &&
     (rest.length===1||Array.isArray(rest[1])||object(rest[1]))) {
    c=rest.shift();note('coordenadas de apoyo X y Z');
  }
  const options=object(rest.at(-1))?{...rest.pop()}:{};
  for(const field of ['crown','infill','stock','roofShape']){
    const value=options[field];
    if(typeof value==='string'&&value.startsWith(field+' ')){
      options[field]=value.slice(field.length+1);
      note(field+' · prefijo duplicado');
    }
  }
  if(kind==='steps'&&options.repeat>=2&&options.repeat<=12&&options.steps==null&&
      options.step==null&&!options.scatter&&!options.around){
    options.steps=options.repeat;
    delete options.repeat;
    note('número de peldaños');
  }
  let size;
  if(rest.length===1&&Array.isArray(rest[0]))size=rest[0];
  else if(rest.length===3&&rest.every(metric))size=rest;
  else if(rest.length)fail('Tras las coordenadas usa [ancho,alto,fondo] y un objeto de opciones.');
  if(size && (size.length!==3||!size.every(metric)))fail('Las tres dimensiones deben ser positivas y como máximo 110.');
  if(['kind','type','x','y','z','position',...(size?['size']:[])].some(k=>Object.hasOwn(options,k)))
    fail('La fila ya contiene estas coordenadas, tipo o medidas.');
  const o={kind,...options,...(size?{size}:{})};
  const link=typeof a==='string' && /^(top|front|back|left|right):(.{1,40})$/.exec(a);
  if(typeof kind!=='string'||(!link&&!Number.isFinite(a))||!Number.isFinite(b)||!Number.isFinite(c))
    fail('Usa [tipo,x,baseY,z] o [tipo,"top:nombre",u,v].');
  if(!link){
    o.x=a;o.y=b;o.z=c;
    if(centered.includes(kind)){
      const dims=sizeOf(o);
      if(!dims)fail('Comprueba las medidas y la escala.');
      o.y=round(o.y+dims[1]/2);
    }
    return o;
  }
  const [,face,label]=link;
  const matches=prev.filter(q=>q?.label===label && q.def===o.def);
  if(!matches.length&&/^#[1-9]\d?$/.test(label)){
    const index=Number(label.slice(1))-1;
    if(prev[index] && prev[index].def===o.def)matches.push(prev[index]);
  }
  const key=label.toLowerCase();
  if(!matches.length){
    const same=prev.filter(q=>q?.def===o.def&&typeof q?.label==='string'&&q.label.toLowerCase()===key);
    const type=key==='desk'?'table':key;
    const unlabelled=supports.has(type)?prev.filter(q=>q?.def===o.def&&q?.kind===type&&!q.label):[];
    if(same.length===1)matches.push(...same);
    else if(!same.length&&unlabelled.length===1)matches.push(...unlabelled);
    if(matches.length)note('apoyo '+label+' → '+(matches[0].label??matches[0].kind));
  }
  const p=matches[0];
  if(matches.length!==1||!supports.has(p.kind)||(p.repeat??1)!==1||p.pitch||p.roll||p.mirror||
     (['apartment','kiosk'].includes(p.kind)&&!p.size)||!bodies.has(kind)||o.pitch||o.roll)
    fail('«'+label+'» debe ser un soporte único anterior, con medidas conocidas y sin inclinación.');
  if(p.kind==='vial'&&(face!=='top'||!['flower','bouquet'].includes(kind)))
    fail('En el cuello del frasco solo caben flores.');
  if(Math.abs(b)>1||Math.abs(c)>1)fail('Alinea u y v entre −1 y 1.');
  if(face!=='top'&&['lathe','cone'].includes(p.kind))fail('En un perfil curvo usa la cara superior.');
  const parent=sizeOf(p,face==='top'),dims=sizeOf(o);
  if(!parent||!dims||![p.x,p.y??0,p.z,p.yaw??0,o.yaw??0].every(Number.isFinite))fail('Revisa las medidas y el giro de las dos piezas.');
  const [w,h,d]=parent,[cw,ch,cd]=dims;
  const top=face==='top',side=face==='left'||face==='right';
  const sign=face==='left'||face==='back'?-1:1;
  const angle=(p.yaw??0)*Math.PI/180,cs=Math.cos(angle),sn=Math.sin(angle);
  const rel=(o.yaw??0)*Math.PI/180;
  const across=Math.abs(Math.cos(rel))*cw+Math.abs(Math.sin(rel))*cd;
  const deep=Math.abs(Math.cos(rel))*cd+Math.abs(Math.sin(rel))*cw;
  const dx=side?sign*(w+deep)*.5:b*Math.max(0,w-across)*.5;
  const dz=top?c*Math.max(0,d-deep)*.5:side?b*Math.max(0,d-across)*.5:sign*(d+deep)*.5;
  const floor=bottom(p)+(top?h:(h-ch)*.5+c*Math.max(0,h-ch)*.5);
  o.x=round(p.x+dx*cs+dz*sn);
  o.z=round(p.z+dz*cs-dx*sn);
  o.y=round(floor+(centered.includes(kind)?ch/2:0));
  const yaw=(p.yaw??0)+(o.yaw??0)+(top?0:side?sign*90:sign<0?180:0);
  if(Math.abs(o.yaw??0)>360)fail('Gira la pieza entre −360 y 360 grados.');
  if(yaw)o.yaw=round(((yaw+540)%360+360)%360-180);
  if(p.group&&!o.group)o.group=p.group;
  return o;
}

// Human shorthand is resolved in the same local XZ frame as mounts. The
// editable plan retains ordinary actor coordinates, so it remains portable
// to the scene API, project files and the existing inverse-kinematics rig.
function placeCast(out,edits){
  if(!Array.isArray(out.actors)||!out.actors.some(o=>object(o)&&Object.hasOwn(o,'spot')))return;
  const anchors=new Map();
  const people=out.actors.map((actor,i)=>{
    if(!object(actor)||!Object.hasOwn(actor,'spot'))return actor;
    const {spot,u=0,...row}=actor;
    const where='/actors/'+i+'/spot';
    const match=typeof spot==='string'&&/^(back|front|left|right):([\p{L}\p{M}\p{N}_-]{1,40})$/u.exec(spot);
    if(!match||!Number.isFinite(u)||Math.abs(u)>1)
      throw Error(where+' · Usa un lado y un nombre de pieza. La posición u va de −1 a 1.');
    if(Object.hasOwn(row,'x')||Object.hasOwn(row,'z')||row.repeat>1||row.scatter)
      throw Error(where+' · Usa spot o las coordenadas del personaje, sin duplicarlas.');
    const [,side,label]=match;
    const matches=out.items.filter(o=>o?.label===label&&!o.def);
    const parent=matches[0];
    const dims=matches.length===1&&supports.has(parent.kind)&&sizeOf(parent);
    const {scale=1}=row;
    if(!dims||parent.pitch||parent.roll||parent.mirror||parent.repeat>1||parent.scatter||parent.around||
      ![parent.x,parent.z,parent.yaw??0,scale].every(Number.isFinite)||scale<=0)
      throw Error(where+' · «'+label+'» debe identificar un único soporte en la escena.');
    const [w,,d]=dims,edge=side==='left'||side==='right';
    const along=u*Math.max(0,(edge?d:w)*.5-.19*scale);
    const away=(side==='back'||side==='left'?-1:1)*((edge?w:d)*.5+.405*scale);
    const angle=(parent.yaw??0)*Math.PI/180,cs=Math.cos(angle),sn=Math.sin(angle);
    const dx=edge?away:along,dz=edge?along:away;
    row.x=round(parent.x+dx*cs+dz*sn);
    row.z=round(parent.z+dz*cs-dx*sn);
    const facing=(parent.yaw??0)+({back:0,left:90,front:180,right:-90})[side];
    if(!anchors.has(parent))anchors.set(parent,[]);
    anchors.get(parent).push({row,facing,side});
    edits.push(where+' · '+spot+' → X '+row.x.toFixed(2)+', Z '+row.z.toFixed(2));
    return row;
  });
  const wrap=value=>Math.atan2(Math.sin(value*Math.PI/180),Math.cos(value*Math.PI/180))*180/Math.PI;
  for(const rows of anchors.values())for(const {row,facing,side} of rows){
    if(Object.hasOwn(row,'yaw'))continue;
    const other=rows.length===2&&rows.find(v=>v.side!==side)?.row;
    const target=other?Math.atan2(other.x-row.x,other.z-row.z)*180/Math.PI:facing;
    const delta=Math.max(-65,Math.min(65,wrap(target-facing)));
    row.yaw=round(wrap(facing+delta*.78));
    if(other&&!Object.hasOwn(row,'look')&&Math.abs(delta)>3)row.look=round(delta*.22);
  }
  out.actors=people;
}

// Positional rows are an input-only abbreviation. All material, size, number,
// copy and contact checks still run against the public scene contract.
function numericRows(items,edits){
  const rows=[];
  for(const [i,input] of items.entries()){
    const row=typeof input==='string'?sceneLine(input,i,edits):input;
    const value=Array.isArray(row)?rowAt(row,i,rows,edits):row;
    if(Array.isArray(row)&&value.kind==='box'&&value.bevel>0&&value.size&&
       value.bevel<=Math.min(...value.size)&&value.bevel>Math.min(...value.size)/2){
      value.bevel=Math.min(...value.size)/2;
      edits.push('/items/'+i+'/bevel · ajustar al grosor');
    }
    rows.push(value);
  }
  return rows;
}

export function portraitRows(source,edits=[]){
  const out=expandBuilds(source,edits,true);
  return Array.isArray(out?.parts)?{...out,parts:numericRows(out.parts,edits)}:out;
}

export function sceneRows(source,edits=[],brief=''){
  if(!object(source))return source;
  const out=expandBuilds(source,edits);
  // A heading copied out of the world block may be unambiguous. Never
  // replace a nested setting or accept an unknown field, even on repair.
  if(object(out.world)){
    for(const key of ['art','theme','weather','horizon','orbit','sun','haze','palette']){
      if(!Object.hasOwn(out,key)||Object.hasOwn(out.world,key))continue;
      out.world={...out.world,[key]:out[key]};
      delete out[key];
      edits.push('/world/'+key+' · agrupado con el ambiente');
    }
  }
  if(Array.isArray(out.camera)&&out.camera.length===7&&out.camera.every(Number.isFinite)&&
     out.camera[6]>=18&&out.camera[6]<=88&&(!Object.hasOwn(out,'fov')||out.fov===out.camera[6])){
    out.fov=out.camera[6];out.camera=out.camera.slice(0,6);
    edits.push('/camera · ángulo de visión separado');
  }
  if(!Array.isArray(out.items))return out;
  // Some models split types into named arrays. Append only complete,
  // typed rows so all existing item indexes and references stay stable.
  for(const kind of ['sign','door','window','lamp','tree','bench','car']) {
    const key=kind==='bench'?'benches':kind+'s';
    const rows=out[key];
    if(!Array.isArray(rows) || !rows.length || rows.length>80 ||
       !rows.every(row=>object(row) && row.kind===kind)) continue;
    out.items=[...out.items,...rows];
    delete out[key];
    edits.push('/'+key+' → /items · '+rows.length);
  }
  if(out.items.length>80)throw Error('Usa como máximo 80 filas en /items.');
  out.items=numericRows(out.items,edits);
  placeCast(out,edits);
  staging(out,edits,brief);
  if(source.builds&&!out.camera&&!out.framing&&!out.dialogue&&!out.slide&&!out.swing&&
     out.hero===undefined&&Array.isArray(out.actors)&&out.actors.length>0&&out.actors.length<=4){
    out.framing='cast';
    edits.push('/framing · encuadre del reparto');
  }
  return out;
}

// A missing label is a design decision. Offer only earlier, dimensioned
// supports and let the caller revalidate the whole model before showing any.
export function mountingChoices(items){
  try{items=items.map((r,i)=>typeof r==='string'?sceneLine(r,i):r);}catch{return [];}
  const first=items.findIndex(o=>Array.isArray(o)&&typeof o[1]==='string'&&
    /^(top|front|back|left|right):.{1,40}$/.test(o[1]));
  if(first<0)return [];
  const choices=[];
  const describe=row=>Array.isArray(row)?{...(object(row.at(-1))?row.at(-1):{}),kind:row[0]}:row;
  const rows=items.map(describe);
  for(let i=first;i<items.length;i++){
    const row=items[i];
    if(!Array.isArray(row)||typeof row[1]!=='string')continue;
    const link=/^(top|front|back|left|right):(.{1,40})$/.exec(row[1]);
    if(!link)continue;
    const label=link[2],id=label.toLowerCase(),prev=rows.slice(0,i);
    const matches=prev.filter(o=>typeof o?.label==='string'&&o.label.toLowerCase()===id);
    const kind=id==='desk'?'table':id;
    const same=prev.filter(o=>o?.kind===kind&&!o.label);
    if(matches.length===1||(!matches.length&&same.length===1))continue;
    for(let n=i-1;n>=0&&choices.length<4;n--){
      const candidate=rows[n];
      if(!candidate||!supports.has(candidate.kind)||candidate.def||candidate.repeat>1||
         (matches.length?!matches.includes(candidate):same.length&&!same.includes(candidate)))continue;
      // Use a private row number, then immediately lower it to ordinary
      // coordinates. No artificial labels enter the editor or undo history.
      const next=items.map(item=>Array.isArray(item)&&typeof item[1]==='string'&&
        item[1].slice(item[1].indexOf(':')+1)===label?
        [item[0],item[1].split(':')[0]+':#'+(n+1),...item.slice(2)]:item);
      let resolved;
      try{resolved=sceneRows({items:next},[]).items;}catch{continue;}
      choices.push({items:resolved,to:'Apoyar «'+label+'» en '+(candidate.label??candidate.kind)+' · pieza '+(n+1)});
    }
    return choices;
  }
  return choices;
}

// Never guess a hex digit. A manually selected fallback removes only
// malformed colour overrides; a complete validation is still required.
export function themeColors(input){
  if(!Array.isArray(input.items)||!input.world?.theme)return;
  let rows;
  try{rows=sceneRows(input).items;}catch{return;}
  const affected=new Set();
  const items=rows.map((src,i)=>{
    const row={...src};
    for(const key of ['color','trim']){
      const value=row[key];
      if(typeof value==='string'&&/^#[a-zA-Z0-9]{3,8}$/.test(value)&&!/^#[0-9A-Fa-f]{6}$/.test(value)){
        delete row[key];
        affected.add(i+1);
      }
    }
    return row;
  });
  if(!affected.size||affected.size>5)return;
  return {items,to:'Usar la paleta en '+(affected.size===1?'la pieza ':'las piezas ')+[...affected].join(', ')};
}

// A single line returning down the inside of a turned vessel may graze the
// outer profile. Only shrink the final inner radius, in whole millimetres,
// within both a relative and an absolute bound. Keep every exterior point.
export function innerWallChoice(input){
  if(!Array.isArray(input.items))return;
  let rows;
  try{rows=sceneRows(input).items;}catch{return;}
  for(const [i,row] of rows.entries()){
    if(row?.kind!=='lathe'||row.wall!=null||row.fixed||row.fit===false||row.handle||
        !validProfileNumbers('lathe',row.profile)||row.profile.length<3)continue;
    const profile=row.profile,outer=profile.slice(0,-1);
    const [radius,bottom]=profile.at(-1),[,rim]=outer.at(-1);
    const scale=row.scale??1;
    if(!(Number.isFinite(scale)&&scale>0)||radius<=0||bottom>=rim||
       outer.some(([,y],j)=>j>0&&y<outer[j-1][1])||!checkSolid(row)||checkSolid({...row,profile:outer}))continue;
    const limit=Math.min(20,Math.floor(radius*scale*30));
    for(let mm=1;mm<=limit;mm++){
      const end=+(radius-mm/(1000*scale)).toFixed(7);
      const next={...row,profile:[...outer,[end,bottom]]};
      if(end<=0||checkSolid(next))continue;
      const items=rows.slice();
      items[i]=next;
      return {items,to:'Reducir '+mm+' mm el radio interior de la pieza '+(i+1)+' para evitar el cruce'};
    }
  }
}
