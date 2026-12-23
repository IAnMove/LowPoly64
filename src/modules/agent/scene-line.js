import { primitiveSize } from '../retro/solid-fields.js';
import { realmBounds } from '../retro/realm-fields.js';

// A scenery line is a fixed list of values, not an expression language.
// No prototypes, JSON fragments, paths, function calls or resource loading.
// Desugar into the numeric rows so every input uses identical bounds,
// mounting rules and final tool validation.
const properties=new Set(['yaw','pitch','roll','taper','scale','repeat','glow','opacity','steps','rise','radius','height','width','depth','bevel','thickness','arc','spokes']);
const words=new Set(['label','group','color','trim','material','roofShape','crown','infill','stock','surround','cut','of','panel']);
const number=/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/;
const identifier=/^[\p{L}\p{M}\p{N}_#-]+$/u;
const mount=/^(?:top|front|back|left|right):[\p{L}\p{M}\p{N}_#-]{1,40}$/u;

export function sceneLine(text,i,edits=[],radial=false){
  const note=what=>edits.push('/items/'+i+' · '+what);
  const fail=reason=>{throw Error('Revisa /items/'+i+' · '+reason);};
  if(text.length>384)fail('Máximo de 384 caracteres por pieza.');
  const fields=text.trim().split(/\s+/);
  if(['shape','kind'].includes(fields[0])&&/^[a-zA-Z]+$/.test(fields[1])){
    fields.shift();note('prefijo de tipo');
  }
  if(fields[0]==='shape'&&fields.slice(1,7).length===6&&fields.slice(1,7).every(n=>number.test(n))){
    fields[0]='box';note('volumen rectangular por medidas');
  }
  if(['block','pillar_block','stone_block','wood_block'].includes(fields[0])){
    note(fields[0]+' → caja');
    fields[0]='box';
  }
  if(['post','posts','pole'].includes(fields[0])&&fields.slice(1,6).length===5&&
     fields.slice(1,6).every(f=>number.test(f))&&!number.test(fields[6])&&+fields[4]>0&&+fields[5]>0){
    fields.splice(6,0,fields[4]);
    note('poste de sección cuadrada');
  }
  if(['post','posts','pole'].includes(fields[0])&&fields.filter(f=>number.test(f)).length>4){
    fields[0]='box';
    note('poste rectangular');
  }
  if(!/^[a-z][a-zA-Z0-9]{0,24}$/.test(fields[0]))fail('Empieza por el tipo de pieza.');
  const parts=[fields.shift()];
  if(mount.test(fields[0]))parts.push(fields.shift());
  const decimal=token=>{
    if(!number.test(token)||!Number.isFinite(Number(token)))fail('Escribe una medida en metros.');
    return Number(token);
  };
  while(number.test(fields[0]))parts.push(decimal(fields.shift()));
  // A full, uninterrupted size may come after key=value options. Pull
  // only this unique triple forward. Do not mix it with named dimensions.
  if(parts.length===4&&fields.length>=4){
    const start=fields.findIndex(v=>number.test(v)), triple=fields.slice(start,start+3);
    if(start>0&&triple.length===3&&triple.every(v=>number.test(v)&&Number(v)>0)&&
       fields.every((v,n)=>n>=start&&n<start+3||v.includes('='))&&
       !fields.some(v=>/^(?:width|height|depth|radius|profile)=/.test(v))){
      parts.push(...fields.splice(start,3).map(decimal));
      note('medidas después de las opciones');
    }
  }
  // Some CAD dialects use centre + radius for a sphere and centre +
  // radius + height for a cylinder. Interpret the latter as radial only
  // inside a definition that uses the former. Full sizes stay unchanged.
  if(parts[0]==='sphere'&&parts.length===5&&Number.isFinite(parts[1])&&parts[4]>0&&
     !fields.some(w=>/^(?:width|height|depth|radius)=/.test(w))){
    const r=parts.pop();
    parts[2]-=r;
    parts.push(2*r,2*r,2*r);
    note('centro y radio de la esfera');
  }
  if(['cylinder','cone'].includes(parts[0])&&parts.length===6&&parts[4]>0&&parts[5]>0&&
     fields.every(w=>!(/^(?:width|height|depth|radius)=/.test(w)))){
    if(radial&&Number.isFinite(parts[1])){
      parts[2]-=parts[5]/2;
      parts[4]*=2;
      note('centro, radio y altura');
    }else note('diámetro y altura');
    parts.push(parts[4]);
  }
  if(parts[0]==='tube'&&fields.some(s=>s.startsWith('profile='))){
    parts[0]='pipe';
    note('tube → pipe');
  }
  if(parts[0]==='pipe'&&parts.length===5&&parts.at(-1)>0&&fields.some(s=>s.startsWith('profile='))&&
     !fields.some(s=>s.startsWith('radius='))){
    fields.push('radius='+parts.pop());
    note('radio del tubo');
  }
  if(parts[0]==='extrude'&&parts.length===5&&parts[4]>0&&fields.some(s=>s.startsWith('profile='))&&
     !fields.some(s=>s.startsWith('depth='))){
    fields.push('depth='+parts.pop());
    note('grosor de la silueta');
  }
  const [kind,anchor]=parts;
  const bounds=Object.hasOwn(realmBounds,kind)?realmBounds[kind]:null;
  if(parts.length===5&&parts.at(-1)===0&&typeof anchor==='string'&&anchor.startsWith('front:')){
    parts.pop();
    note('coordenadas frontales, profundidad cero');
  }
  if(bounds&&parts.length===5&&parts[4]>0){
    // One measure defines the diameter of a rosette or the height of
    // an upright detail. Scale proportionally in all three dimensions.
    const reference=kind==='rosette'?0:1;
    const value=parts.pop();
    parts.push(...bounds.map((n,j)=>j===reference?value:n*value/bounds[reference]));
    note(kind==='rosette'?'diámetro proporcional':'altura proporcional');
  }
  if(bounds&&parts.length===6&&['rosette','banner','slab','shelf'].includes(kind)){
    parts.push(bounds[2]);
    note('fondo predeterminado');
  }
  if(bounds&&parts.length===6&&['vial','flower','bouquet','lantern','brazier','torch','candelabra','candle'].includes(kind)){
    parts.push(parts[4]*bounds[2]/bounds[0]);
    note('fondo proporcional al ancho');
  }
  // A column has a circular section by default. Some models use a
  // zero in one horizontal extent to mean "same as the diameter".
  if(kind==='column'&&parts.length===7&&parts[5]>0&&
      (parts[4]===0&&parts[6]>0||parts[4]>0&&parts[6]===0)){
    parts[4]=parts[6]=Math.max(parts[4],parts[6]);
    note('columna · sección circular');
  }
  if(parts.length!==4&&parts.length!==7)
    fail('Usa tipo X baseY Z, seguido opcionalmente de ancho alto fondo. Para apoyar usa tipo top:nombre U V.');
  const options={},seen=new Set();
  while(fields.length){
    let field=fields.shift();
    if(['width','height','depth','steps','rise'].includes(field)&&number.test(fields[0]))
      field+='='+fields.shift();
    if(['arch','shelf'].includes(kind)&&field.startsWith('shelf=')){
      field='stock='+field.slice(6);
      note('contenido del estante');
    }
    if(field.startsWith('label:')){
      field='label='+field.slice(6);
      note('separador de etiqueta');
    }
    if(kind==='window'&&field.startsWith('frame=')){
      field='trim='+field.slice(6);
      note('color del marco');
    }
    if(kind==='sign'&&field.startsWith('text=')&&identifier.test(field.slice(5))&&
       /^[\p{L}\p{M}\p{N}-]+$/u.test(fields[0]??'')){
      while(/^[\p{L}\p{M}\p{N}-]+$/u.test(fields[0]??'')&&field.length<45)field+='_'+fields.shift();
      note('palabras del rótulo');
    }
    const pair=field.indexOf('=');
    const key=field.slice(0,pair),value=field.slice(pair+1);
    if(pair<1||!value||seen.has(key))fail('Usa una vez cada opción, en formato clave=valor.');
    seen.add(key);
    if(properties.has(key))options[key]=decimal(value);
    else if(key==='profile'&&kind==='lathe'){
      if(parts.length!==4)fail('El perfil ya define las medidas del torno.');
      const points=value.split(',');
      if(points.every(point=>point.startsWith('r:'))){
        points.forEach((point,i)=>{points[i]=point.slice(2);});
        note('etiqueta de radio');
      }
      if(points.length<2||points.length>16)fail('El torno usa de 2 a 16 pares de radio y altura.');
      if(points.length>=3&&points.at(-1)==='0'&&points.at(-2).includes(':')){
        // A bare final zero closes the last ring on the axis at its height.
        points[points.length-1]='0:'+points.at(-2).split(':')[1];
        note('cierre del torno en el eje');
      }
      options.profile=points.map(point=>{
        const values=point.split(':');
        if(values.length!==2)fail('Escribe el perfil como radio:altura,radio:altura.');
        return values.map(decimal);
      });
      // An overhang and a return down the inner wall are legal in the
      // full editor. Leave self-intersection and clearance to checkSolid.
      const baseline=options.profile[0][1];
      if(baseline>0&&baseline<=110&&Number.isFinite(anchor)&&options.profile.every(([,y])=>y>=baseline&&y<=110)){
        // Translate both the axis and its profile. Each ring keeps its
        // original world height, including when a definition is copied.
        parts[2]+=baseline;
        options.profile=options.profile.map(([r,y])=>[r,y-baseline]);
        note('origen del perfil, alturas conservadas');
      }
      if(options.profile[0][1]!==0||options.profile.some(([,y])=>y<0))
        fail('El perfil parte de la base a altura 0.');
    }
    else if(key==='profile'&&['pipe','sweep','loft','extrude'].includes(kind)){
      if(parts.length!==4)fail('El perfil ya define las medidas.');
      options.profile=value.split(',').map(point=>point.split(':').map(decimal));
    }
    else if(key==='tiles')(options.finish??={}).tiles=decimal(value);
    else if(key==='pattern'&&identifier.test(value))(options.finish??={}).pattern=value;
    else if(key==='step'||key==='end')options[key]=value.split(',').map(decimal);
    else if(words.has(key)&&identifier.test(value))options[key]=value;
    else if((key==='text'||key==='ink')&&identifier.test(value)){
      (options.finish??={})[key]=key==='text'?value.replaceAll('_',' '):value;
    }else fail('Opción desconocida o valor inválido · '+key.slice(0,30));
  }
  if(kind==='lathe'&&('width' in options||'height' in options||'depth' in options||'radius' in options))
    fail('El perfil ya define las medidas del torno.');
  if(['banner','cloth','awning'].includes(kind)&&options.material==='silk'){
    options.material='damask';
    note('seda · tejido adamascado');
  }
  if(options.material==='brass'){
    options.material='patina';
    note('latón patinado');
  }
  if('rise' in options){
    if(kind!=='steps'||!Number.isInteger(options.steps)||'height' in options)
      fail('Usa rise con el número de peldaños y sin altura total.');
    const total=options.steps*options.rise;
    if(parts.length===7){
      if(Math.abs(parts[5]-total)>1e-7)fail('La altura total no coincide con los peldaños.');
    }else options.height=total;
    delete options.rise;
    note('altura de la escalera por peldaño');
  }
  if(kind==='arch'&&options.surround==='stone'&&(!options.material||['ashlar','stone'].includes(options.material))){
    options.surround='wall';
    options.material??='stone';
    note('muro de piedra');
  }
  // Named dimensions are another spelling of the same box. If both
  // forms occur, require the caller to choose instead of overriding one.
  // An extruded polygon defines its own XY bounds. Its depth is the
  // actual extrusion thickness, not the Z component of a bounding box.
  if(kind==='extrude'&&('width' in options||'height' in options))
    fail('La silueta ya define el ancho y la altura. Usa depth para el grosor.');
  const extent=Object.hasOwn(options,'width')||kind!=='extrude'&&Object.hasOwn(options,'depth');
  if(extent||(bounds&&('height' in options||'radius' in options))){
    if(parts.length>4)fail('Indica las medidas solo una vez.');
    if('radius' in options&&(extent||kind!=='rosette'))fail('Usa el radio solo en un rosetón circular.');
    let size;
    if('radius' in options){
      if('height' in options)fail('Usa solo el radio para el rosetón.');
      size=[options.radius*2,options.radius*2,bounds[2]];
    }else if(!extent){
      size=bounds.map(v=>v*options.height/bounds[1]);
    }else{
      const dims=primitiveSize({kind});
      if(kind==='roof'&&['spire','dome'].includes(options.roofShape)&&options.width&&!options.depth){
        dims[2]=options.width;
        note('cubierta de base cuadrada');
      }
      size=[options.width??dims[0],options.height??dims[1],options.depth??dims[2]];
    }
    parts.push(...size);
    for(const key of ['radius','height','width','depth'])delete options[key];
  }
  if(kind==='cone'&&options.roofShape==='spire'){
    delete options.roofShape;
    note('la forma cónica ya acaba en punta');
  }
  if(kind==='beam'&&parts.length===7&&!options.end){
    parts[0]='box';
    options.material??='timber';
    seen.add('material');
    note('viga de sección rectangular');
  }
  if(seen.size)parts.push(options);
  return parts;
}

// Some models write both a world position AND a local mount. They can differ
// by metres. Recover each interpretation separately and validate both before
// offering a choice. Never discard arbitrary tokens or executable content.
export function positionChoices(items){
  if(!items.every(row=>typeof row==='string'&&row.length<=384))return [];
  const xyz=[],anchored=[],duplicate=[],extras=[];
  for(const [i,row] of items.entries()){
    const words=row.trim().split(/\s+/);
    const kind=words[0];
    const start=words.findIndex((k,j)=>j>3&&mount.test(k));
    const a=words.slice(),b=words.slice();
    if(start>0){
      if(![4,7].includes(start)||!words.slice(1,start).every(w=>number.test(w))||
          !number.test(words[start+1])||!number.test(words[start+2]))return [];
      duplicate.push(i+1);
      const slot=a.splice(start,3);
      b.splice(start,3);
      b.splice(1,3,...slot);
    }
    for(const word of words){
      if(kind==='arch'||!/^crown=(point|round|flat|wall)$/.test(word))continue;
      if(extras.length>=3||extras.includes(i+1))return [];
      a.splice(a.indexOf(word),1);b.splice(b.indexOf(word),1);
      extras.push(i+1);
    }
    xyz.push(a.join(' '));
    anchored.push(b.join(' '));
  }
  if(!duplicate.length||duplicate.length>6)return [];
  const which=duplicate.join(', ')+(extras.length?' · sin corona en '+extras.join(', '):'');
  return [{items:xyz,to:'Usar XYZ en '+which},{items:anchored,to:'Usar anclajes en '+which}];
}

// Offer a choice only when the model used plain numeric positions. Never
// collapse a separate row if anything addresses other rows by index.
export function lineChoices(rows){
  if(!rows.every(row=>typeof row==='string'&&row.length<=384&&!row.includes(':#')))return [];
  const items=[],notes=[];
  let extra;
  for(const [i,row] of rows.entries()){
    if(/^(material|color|trim|stock|infill|crown|surround|roofShape)=#?[\w-]{1,30}$/.test(row.trim())){
      if(!items.length||notes.length>=3)return [];
      items[items.length-1]+=' '+row.trim();
      notes.push('unir opción '+(i+1)+' a la fila anterior');
      continue;
    }
    const parts=row.trim().split(/\s+/);
    const numbers=parts.slice(1,5);
    // XYZ + one unlabelled number AND separately named sizes. If the
    // renderer can interpret that fourth value as a valid size, wait.
    if(numbers.length===4&&numbers.every(s=>number.test(s)&&Math.abs(Number(s))<=180)&&
       Number(numbers[3])<=0&&!number.test(parts[5])&&parts.slice(5).some(s=>/^(width|height|depth)=/.test(s))){
      if(extra)return [];
      extra={row:i+1,index:items.length,parts};
    }
    items.push(row);
  }
  if(!extra)return notes.length?[{items,to:notes.join(' · ')}]:[];
  const {row,index,parts}=extra;
  const choices=[];
  for(const keep of [3,4]){
    if(keep===4&&Number(parts[3])===Number(parts[4]))continue;
    const updated=items.slice();
    updated[index]=[...parts.slice(0,3),parts[keep],...parts.slice(5)].join(' ');
    const title='Fila '+row+' · usar Z = '+parts[keep]+' y omitir '+parts[7-keep];
    choices.push({items:updated,to:[title,...notes].join(' · ')});
  }
  return choices;
}

// Some models use three zeros for "standard size" and give both
// overall and per-tread dimensions on stairs. Do not resolve these
// ambiguities silently. Revalidate each proposal in prepareDirect.
export function dimensionChoices(items){
  if(!items.every(v=>typeof v==='string'&&v.length<=384))return [];
  const standard=[],treads=[],defaults=[];
  let stairs;
  for(const [i,row] of items.entries()){
    const words=row.trim().split(/\s+/);
    const kind=words[0];
    const valid=words.length>=7&&
      (number.test(words[1])||mount.test(words[1]))&&words.slice(2,4).every(n=>number.test(n));
    if(valid&&words.slice(4,7).every(v=>number.test(v)&&Number(v)===0)&&
       (Object.hasOwn(realmBounds,kind)||['column','arch','roof','table','bench','counter','bridge'].includes(kind))&&
       !words.slice(7).some(v=>/^(?:height|width|depth|radius)=/.test(v))){
      defaults.push(i+1);
      const next=[...words.slice(0,4),...words.slice(7)].join(' ');
      standard.push(next);treads.push(next);
      continue;
    }
    if(valid&&kind==='steps'&&words.length>=10&&words.slice(4,10).every(v=>number.test(v)&&Number(v)>0)){
      const [width,height,depth,n,rise,run]=words.slice(4,10).map(Number);
      if(stairs||!Number.isInteger(n)||n<2||n>12||rise>3||run>3||height>110||depth>110)return [];
      const next=(h,d)=>[...words.slice(0,4),width,h,d,'steps='+n,...words.slice(10)].join(' ');
      const total=v=>Number((n*v).toFixed(8));
      standard.push(next(height,depth));treads.push(next(total(rise),total(run)));
      stairs={id:i+1,n,outer:[height,depth],inner:[total(rise),total(run)]};
      continue;
    }
    standard.push(row);treads.push(row);
  }
  if(defaults.length>4)return [];
  const intro=defaults.length?'Usar tamaño estándar en '+defaults.join(', '):'';
  if(!stairs)return intro?[{items:standard,to:intro}]:[];
  const choice=(items,size)=>({items,to:[intro,stairs.n+' peldaños en '+stairs.id+
    ' · alto '+size[0]+' m y fondo '+size[1]+' m'].filter(Boolean).join(' · ')});
  const options=[choice(standard,stairs.outer)];
  if(stairs.outer.some((n,k)=>n!==stairs.inner[k]))options.push(choice(treads,stairs.inner));
  return options;
}

// Some models mix the two coordinate systems. An impossible negative
// height after top: may be a third offset. Keep this a choice, not an
// automatic rewrite. Actor reminders can only be removed when matching
// actors already exist and no instruction addresses an item by index.
export function offsetChoices(plan){
  const {items,actors}=plan;
  if(plan.slide||plan.watch||plan.swing||Number.isInteger(plan.hero)||
      !items.every(s=>typeof s==='string'&&s.length<=384&&!s.includes(':#')))return [];
  const first=[],last=[],third=[],refs=[];
  for(const [i,row] of items.entries()){
    if(/^existing (?:vendor|customer|merchant|actor|character|person|seller|buyer|npc)$/i.test(row.trim())){
      refs.push(i+1);
      continue;
    }
    const parts=row.trim().split(/\s+/);
    const xyz=parts.slice(2,5);
    if(Object.hasOwn(realmBounds,parts[0])&&mount.test(parts[1])&&parts[1].startsWith('top:')&&
        xyz.length===3&&xyz.every(s=>number.test(s)&&Math.abs(Number(s))<=1)&&
        Number(xyz[2])<=0&&!number.test(parts[5])){
      third.push(i+1);
      first.push([...parts.slice(0,4),...parts.slice(5)].join(' '));
      last.push([...parts.slice(0,3),...parts.slice(4)].join(' '));
    }else{
      first.push(row);last.push(row);
    }
  }
  if(third.length>6||refs.length>4||refs.length&&(!Array.isArray(actors)||actors.length<refs.length))return [];
  const note=refs.length?'Omitir recordatorios '+refs.join(', ')+' y conservar el reparto':'';
  if(!third.length)return refs.length?[{items:first,to:note}]:[];
  const choice=(items,axes)=>({items,to:['Anclar con '+axes+' en '+third.join(', '),note].filter(Boolean).join(' · ')});
  return [choice(last,'X y Z'),...(first.some((s,i)=>s!==last[i])?[choice(first,'X e Y')]:[])];
}
