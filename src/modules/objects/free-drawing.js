// Author in a single centimetre grid. Lower only numeric data and validated
// identifiers to the workshop, with no access to the component catalogue.
// No part name, title, prompt or model ID affects the resulting geometry.
import { drawingLines, drawingRows, sectionChain, rowKeys, untangle, depthFirst, planarRows, padDepth, removeStraight, trimSpikes } from './drawing-rows.js';
import { sheetProfile, splitCorners } from './drawing-sheet.js';
import { panelBox, throughHoles } from './drawing-holes.js';
import { drawingInk } from './drawing-ink.js';
import { drawingAnchors, anchoredRow } from './drawing-anchors.js';
import { checkData } from './template-source.js';
import { MAX_PARTS, SURFACES } from './object-schema.js';

const identifier=/^[a-zA-Z][a-zA-Z0-9_-]{0,47}$/;
const decimal=/^[+-]?(?:\d+(?:\.\d{0,3})?|\.\d{1,3})$/;
const basic=new Map([['ball','sphere'],['box','bevel'],['cyl','cylinder'],['cone','cone'],['ring','ring']]);
const strokes=new Map([['path','brush'],['ribbon','ribbon'],['ribbonxz','ribbonxz'],['ribbonyz','ribbonyz']]);
const relief=/^(dot|stamp|line)@([a-zA-Z][\w-]{0,47})(\*?)$/;
const profiles=new Set(['loft','loftz','block','blockz']);
const sections=new Set(['Y','Z','B']);
const pads=new Map([['pad','xy'],['padxz','xz'],['padyz','yz']]);
const known=op=>op==='sheet'||op==='oval'||pads.has(op)||sections.has(op)||profiles.has(op)||relief.test(op)||basic.has(op)||strokes.has(op)||['xy','xz','yz'].includes(op);
const round=x=>+x.toFixed(7);
const metres=x=>round(x/100);
const call=(id,...values)=>id+'('+values.flat().join(',')+')';
const at=xyz=>call('at',xyz.map(metres));
const extent=values=>{
  const lo=Math.min(...values),hi=Math.max(...values);
  return [round(hi-lo),round((lo+hi)/2)];
};
function problem(path,reason,part,paintIndex){
  const n=path.match(/^\/draw\/(\d+)/)?.[1];
  const where=n!==undefined?'Trazo '+(+n+1)+(part?' · '+part:''):'Dibujo';
  throw Object.assign(Error(where+' · '+reason),{code:'INVALID_DRAWING',path,part,
    ...(paintIndex===undefined?{}:{paintIndex}),
    details:[{path,message:reason,...(part?{part}:{})}]});
}
function colors(palette,changes){
  if(palette===undefined)return new Map();
  if(!palette||typeof palette!=='object'||Array.isArray(palette)||!Object.keys(palette).length||Object.keys(palette).length>32)
    problem('/palette','Indica de 1 a 32 colores en palette.');
  const map=new Map();
  for(const [id,value] of Object.entries(palette)){
    const match=typeof value==='string' && value.trim().match(/^(#[\da-fA-F]{6})(?:\s+([a-zA-Z][a-zA-Z -]{0,31}))?$/);
    if(!identifier.test(id)||!match)
      problem('/palette/'+id,'Usa un nombre corto y un color, por ejemplo "#226688 paint".');
    let material=match[2]?.toLowerCase()??'paint';
    if(!SURFACES.includes(material)){
      changes.push('Material de '+id+' no disponible · se conserva el color con pintura');
      material='paint';
    }
    map.set(id,[match[1],material]);
  }
  return map;
}

// Frame every cross-section in a common bounding box. The centre of a
// slice need not lie on the centreline. A +90° turn about X maps local
// height to world Z and local depth to *negative* world Y.
function carved(op,t,fail,amend){
  if(t.length<2||t.length>8||t.some(p=>p.length!==5))
    fail('Usa de 2 a 8 secciones X,Y,Z,ancho,fondo (o alto en Z).');
  // Only infer a mislabeled axis when the claimed levels cannot be
  // ordered and the other axis is unambiguous. Never guess a subject.
  if(op!=='B'){
    const axis=op==='Y'?1:2, other=3-axis;
    const levels=t.map(p=>p[axis]), alt=t.map(p=>p[other]);
    const ascending=alt.every((v,i)=>!i||v>alt[i-1]);
    const descending=alt.every((v,i)=>!i||v<alt[i-1]);
    if(new Set(levels).size<levels.length && (ascending||descending) &&
       extent(alt)[0] >= Math.max(1,extent(levels)[0]*4)){
      const next=op==='Y'?'Z':'Y';
      amend('Eje de secciones '+op+' → '+next);
      op=next;
    }
  }
  const horizontal=op==='Z';
  const levels=t.map(([x,y,z,w,d])=>horizontal?[z,x,-y,w,d]:[y,x,z,w,d]);
  if(levels.some(p=>p[3]<1||p[4]<1))fail('Las secciones deben medir al menos 1 cm.');
  if(levels.some(([y],i)=>i&&y<levels[i-1][0])){
    levels.sort((a,b)=>a[0]-b[0]);
    amend('Secciones ordenadas');
  }
  // A named joint may land on the same station as an explicit cut.
  // A loft accepts only one section there. Preserve the union's extents
  // if the two footprints have a common interior. Never bridge a gap.
  for(let i=1;i<levels.length;i++){
    const [y,x,z,w,d]=levels[i],prev=levels[i-1];
    if(y!==prev[0])continue;
    const dx=Math.abs(x-prev[1])*2/(w+prev[3]),dz=Math.abs(z-prev[2])*2/(d+prev[4]);
    if((op==='B'?Math.max(dx,dz):Math.hypot(dx,dz))>=1)fail('Secciones separadas a la misma altura. Usa dos trazos.');
    const [width,mx]=extent([x-w/2,x+w/2,prev[1]-prev[3]/2,prev[1]+prev[3]/2]);
    const [depth,mz]=extent([z-d/2,z+d/2,prev[2]-prev[4]/2,prev[2]+prev[4]/2]);
    levels.splice(i-1,2,[y,mx,mz,width,depth]);
    amend('Secciones solapadas en el mismo nivel agrupadas');
    i--;
  }
  const [height,mid]=extent(levels.map(p=>p[0]));
  if(height<1||levels.some(([y],i)=>i&&y===levels[i-1][0]))
    fail('Usa alturas distintas en Y o profundidades distintas en Z.');
  const span=i=>extent(levels.flatMap(p=>[p[i]-p[i+2]/2,p[i]+p[i+2]/2]));
  const [width,x]=span(1),[depth,z]=span(2);
  const rows=levels.flatMap(([y,u,v,w,d])=>[(y-levels[0][0])/height,w/width,d/depth,(u-x)/width,(v-z)/depth].map(round));
  const ops=[call('loft5',[width,height,depth].map(metres),rows),at(horizontal?[x,-z,mid]:[x,mid,z])];
  if(horizontal)ops.push('rotate(90,0,0)');
  if(op==='B')ops.push('boxiness(1)');
  return {ops,front:[width,horizontal?depth:height],points:t.length,centered:t.every(p=>!p[0])};
}

function numbers(raw,fail,op,amend){
  if(basic.has(op)&&/\br[xyz]\b/.test(raw)){
    const axes=['0','0','0'],seen=new Set();
    const prefix=raw.slice(0,raw.search(/\br[xyz]\b/));
    const named=raw.slice(prefix.length).trim().split(/\s+/);
    for(let i=0;i<named.length;i+=2){
      const k=['rx','ry','rz'].indexOf(named[i]);
      if(k<0||seen.has(k)||!decimal.test(named[i+1]))fail('Indica los giros con tres ángulos.');
      axes[k]=named[i+1];
      seen.add(k);
    }
    raw=prefix+' '+axes.join(',');
    amend('Giros con eje explícito');
  }
  const parts=raw.trim().replace(/\s*,\s*/g,',').split(/\s+/);
  return parts.map(group=>group.split(',').map(s=>{
    if(!decimal.test(s)||Math.abs(+s)>5000)fail('Usa grupos de números en centímetros y separa los grupos con espacios.');
    return +s;
  }));
}
function form(op,t,fail,amend,supports){
  const inflate=pads.has(op);
  if(inflate)op=pads.get(op);
  if(sections.has(op)){
    if(t.length===2&&t.every(p=>p.length===3)){
      amend('Perfil de sección constante');
      return form(op==='B'?'box':'cyl',op==='Z'?[t[0],[t[1][0],t[1][2],t[1][1]],[90,0,0]]:t,fail,amend,supports);
    }
    if(t.length%2===0&&t.every((p,i)=>p.length===(i%2?2:3))){
      t=t.filter((_,i)=>!(i%2)).map((p,i)=>p.concat(t[i*2+1]));
      amend('Centros y medidas agrupados en secciones');
    }
    return carved(op,t,fail,amend);
  }
  // A full XYZ origin plus a separate scalar is an explicit local
  // drawing plane. Keep the ordinary depth,thickness form absolute.
  if(['xy','xz','yz'].includes(op)&&t.length>=5&&t[0].length===3&&t[1].length===1&&t.slice(2).every(p=>p.length===2)){
    const [x,y,z]=t[0], [a,b,c]=op==='xy'?[x,y,z]:op==='xz'?[x,z,y]:[y,z,x];
    t=[[c,t[1][0]],...t.slice(2).map(([u,v])=>[a+u,b+v])];
    amend('Contorno relativo al origen XYZ indicado');
  }
  if(['xy','xz','yz'].includes(op)&&t.length>=2&&t[0].length===1&&t[1].length===1){
    t=[[...t[0],...t[1]],...t.slice(2)];
    amend('Plano y grosor agrupados');
  }
  if(profiles.has(op)&&t[0]?.length===3&&t.length===2&&t[1].length===3){
    const rectangular=op.startsWith('block');
    const horizontal=op.endsWith('z');
    op=rectangular?'box':'cyl';
    if(horizontal&&!rectangular)t=[t[0],[t[1][0],t[1][2],t[1][1]],[90,0,0]];
    amend('Perfil de sección constante');
  }
  const xyz=t[0];
  const size=values=>{
    if(values.some(v=>v<1))fail('Las medidas deben tener al menos 1 cm.');
    return values.map(metres);
  };
  function makeSheet({size:dimensions,outline,angles,center},padded){
    return {ops:[call(padded?'inflate':'extrude',size(dimensions),outline.flat().map(metres)),
      at(center),call('rotate',angles)],front:dimensions.slice(0,2),panel:dimensions.slice(0,2),outline,points:outline.length,centered:Math.abs(center[0])<1e-6};
  }
  if(op==='xy'&&t.length>=3&&t.length<=24&&t.every(p=>p.length===3)){
    const sheet=sheetProfile(t,inflate?undefined:1,fail,amend);
    amend(inflate?'Contorno con esquinas XYZ':'Lámina XYZ de 1 cm');
    return makeSheet(sheet,inflate);
  }
  const corners=inflate&&op==='xy'?splitCorners(t):undefined;
  if(op==='sheet'||corners){
    if(!corners&&xyz.length!==1)fail('Indica primero el grosor de la lámina en centímetros.');
    return makeSheet(sheetProfile(corners??t.slice(1),corners?undefined:xyz[0],fail,amend),Boolean(corners));
  }
  const mounted=op.match(relief);
  if(mounted){
    const [,kind,parent,suffix]=mounted;
    const support=supports.get(parent);
    if(!support)fail('El relieve necesita una pieza anterior. Revisa '+parent+'.');
    if(suffix)amend('Referencia al primer lado de '+parent);
    const uv=v=>{
      if(v.length!==2||v.some(x=>Math.abs(x)>100))
        fail('El relieve usa pares U,V entre -100 y 100, relativos a la pieza.');
      return v.map(metres);
    };
    if(kind==='dot'||kind==='stamp'){
      if(t.length!==2||![2,3].includes(t[1].length))fail('Usa '+kind+'@pieza U,V ancho,alto,fondo.');
      let dimensions=t[1];
      if(kind==='stamp'){
        if(!support.front)fail('Usa una superficie con anchura y altura.');
        if(dimensions.some(n=>n<1||n>100))fail('El tamaño de stamp usa porcentajes de 1 a 100.');
        const basis=[...support.front,Math.min(...support.front)];
        dimensions=dimensions.map((n,i)=>Math.max(1,round(n*basis[i]/100)));
      }
      return {ops:[call('stud',parent,uv(xyz),size(dimensions))],front:dimensions.slice(0,2),
        centered:!xyz[0]&&support.centered,points:1};
    }
    if(xyz.length===2&&t.at(-1)?.length===1&&t.slice(0,-1).every(p=>p.length===2)){
      t=[t.at(-1),...t.slice(0,-1)];
      amend('Grosor del relieve indicado al final');
    }else if(xyz.length===2){
      t.unshift([1]);
      amend('Grosor por defecto de 1 cm');
    }
    if(t.length<3||t.length>13||t[0].length!==1)fail('Usa line@pieza grosor U,V U,V con 2 a 12 puntos.');
    // Lists of joined segments can repeat the common endpoint. Keep a
    // closed loop's final endpoint and drop adjacent repetitions only.
    const path=t.slice(1).map(uv).filter((p,i,all)=>!i||p.some((x,k)=>x!==all[i-1][k]));
    if(path.length<2)fail('El relieve necesita dos puntos distintos.');
    if(path.length!==t.length-1)amend('Extremos repetidos del relieve unidos');
    const front=support.front?.map((width,k)=>t[0][0]+extent(path.map(p=>p[k]))[0]*width/2);
    return {ops:[call('trace',parent,size(t[0]),path.flat())],front,
      centered:support.centered&&path.every(p=>!p[0]),points:path.length};
  }
  if(basic.has(op)){
    const values=t.flat();
    if(op==='ball'&&values.length===4&&t.length===1){
      t=[values.slice(0,3),[values[3]]];
    }
    if([6,9].includes(values.length)&&t.some(p=>p.length!==3)&&!(t[1]?.length===2&&t[2]?.length===1)){
      t=[values.slice(0,3),values.slice(3,6),...(values.length===9?[values.slice(6)]:[])];
      amend('Agrupación de coordenadas');
    }
    if(t[1]?.length===2&&['cyl','cone'].includes(op)){
      t[1]=[...t[1],t[1][0]];
      amend('Base circular por diámetro y altura');
    }
    if(t[1]?.length===1&&op==='ball'){
      t[1]=Array(3).fill(t[1][0]);
      amend('Diámetro uniforme');
    }
    if(t[2]?.length===1){
      t[2]=[t[2][0],0,0];
      amend('Giro único en X');
    }
    if(t.length===4 && t[2].length===3 && t[2].every(v=>v===0)){
      t.splice(2,1);
      amend('Giro nulo redundante');
    }
    if(t.length<2||t.length>3||t.some(v=>v.length!==3))
      fail('Usa centro X,Y,Z, tamaño ancho,alto,fondo y opcionalmente giro X,Y,Z.');
    const rotate=t[2];
    if(rotate?.some(v=>Math.abs(v)>360))fail('El giro está fuera de ±360 grados.');
    const symmetric=!(rotate?.[1]||rotate?.[2])||(op!=='cone'||!rotate[2])&&rotate.every(v=>v%90===0);
    return {ops:[call(basic.get(op),size(t[1])),at(t[0]),...(rotate?.some(Boolean)?[call('rotate',rotate)]:[])],
      boxSize:op==='box'?t[1]:undefined,front:t[1].slice(0,2),peak:!rotate&&['box','ball','cyl'].includes(op)?t[0][2]+t[1][2]/2:undefined,
      centered:t[0][0]===0&&symmetric,axisX:symmetric?t[0][0]:undefined,points:0};
  }
  if(strokes.has(op)){
    if(t[0]?.length===1&&t[0][0]===t.length-1&&t.slice(1).every(p=>p.length===4||p.length===5)){
      t=t.slice(1);
      amend('Cantidad de puntos redundante');
    }
    if(t.length%2===0&&t.every((p,i)=>i%2?p.length===1||p.length===2:p.length===3)){
      t=t.filter((_,i)=>!(i%2)).map((p,i)=>p.concat(t[i*2+1]));
      amend('Secciones junto a sus centros');
    }
    if(t.some(p=>p.length===3)&&t.every(p=>p.length===3||p.length===4||p.length===5)){
      const sizes=t.filter(p=>p.length>3).map(p=>p.slice(3));
      if(sizes.length && sizes.every(p=>String(p)===String(sizes[0]))){
        t=t.map(p=>p.length===3?[...p,...sizes[0]]:p);
        amend('Sección constante indicada una vez');
      }else if(t.length<=16&&t[0].length>3&&t.at(-1).length>3&&sizes.every(p=>p.length===sizes[0].length)){
        // Interpolate only between two explicit sections of equal arity.
        // Parameterise by distance so adding a control point does not
        // change the taper at the existing ones.
        const lengths=[0];
        for(let i=1;i<t.length;i++)
          lengths.push(lengths[i-1]+Math.hypot(...t[i].slice(0,3).map((v,j)=>v-t[i-1][j])));
        let start=0;
        for(let i=1;i<t.length;i++){
          if(t[i].length===3)continue;
          const span=lengths[i]-lengths[start];
          if(span<.99999)fail('Separa los centros consecutivos al menos 1 cm.');
          for(let j=start+1;j<i;j++){
            const fraction=(lengths[j]-lengths[start])/span;
            const section=t[start].slice(3).map((a,k)=>+(a+(t[i][k+3]-a)*fraction).toFixed(3));
            t[j]=[...t[j],...section];
          }
          start=i;
        }
        amend('Grosor intermedio interpolado por distancia');
      }
    }
    if(op==='path'&&t.every(p=>p.length===3)){
      t=t.map(p=>[...p,1]);
      amend('Grosor por defecto de 1 cm');
    }
    // A circular knot is the special case of equal width and depth.
    if(t.every(p=>p.length===4||p.length===5)){
      if(op==='path'&&t.some(p=>p.length===5)){
        op='ribbon';
        amend('Sección ovalada explícita');
      }
      if(op!=='path'&&t.some(p=>p.length===4)){
        t=t.map(p=>p.length===4?[...p,p[3]]:p);
        amend('Sección circular donde solo hay un diámetro');
      }
      if(t.some(p=>p.slice(3).some(x=>x>0&&x<1))){
        t=t.map(p=>p.map((x,j)=>j>=3&&x>0?Math.max(x,1):x));
        amend('Grosor mínimo de 1 cm');
      }
    }
    const width=op==='path'?4:5;
    if(t.length<2||t.length>16||t.some(p=>p.length!==width))
      fail('Cada punto de '+op+' lleva '+width+' números. Usa de 2 a 16 puntos.');
    size(t.flatMap(p=>p.slice(3)));
    if(t.some((p,i)=>i&&Math.hypot(...p.slice(0,3).map((v,k)=>v-t[i-1][k]))<.99999))
      fail('Separa los centros consecutivos al menos 1 cm.');
    // Reference size for proportional marks, derived from the author's
    // control points. It does not depend on the tessellation level.
    const front=[0,1].map(k=>extent(t.flatMap(p=>[p[k]-p[3]/2,p[k]+p[3]/2]))[0]);
    return {ops:[call(strokes.get(op),t.flat().map(metres))],front,centered:t.every(p=>!p[0]),points:t.length};
  }
  let [a,b]=xyz;
  const rows=t.slice(1);
  if(profiles.has(op)){
    const horizontal=op.endsWith('z');
    if(xyz.length===3 && rows.every(r=>r.length===3)){
      const origin=xyz[horizontal?2:1];
      b=xyz[horizontal?1:2];
      xyz.length=2;
      for(const row of rows)row[0]=round(origin+row[0]);
      amend('Secciones relativas al origen XYZ');
    }
    if(xyz.length!==2||rows.length<2||rows.length>8||rows.some(r=>r.length!==3))
      fail(horizontal?'Usa X,Y y entre 2 y 8 secciones Z,ancho,alto.':'Usa X,Z y entre 2 y 8 secciones Y,ancho,fondo.');
    if(rows.some(([y],i)=>i&&y<rows[i-1][0])){
      rows.sort((a,b)=>a[0]-b[0]);
      amend('Secciones ordenadas');
    }
    if(rows.some(([y],i)=>i&&y===rows[i-1][0]))fail('No repitas la misma altura en dos secciones.');
    const [h,y]=extent(rows.map(r=>r[0]));
    const w=Math.max(...rows.map(r=>r[1])),d=Math.max(...rows.map(r=>r[2]));
    size(rows.flatMap(r=>r.slice(1)));
    const shape=rows.flatMap(([t,x,z])=>[round((t-rows[0][0])/h),round(x/w),round(z/d)]);
    const ops=[call('loft',size([w,h,d]),shape),at(horizontal?[a,b,y]:[a,y,b])];
    if(horizontal)ops.push('rotate(90,0,0)');
    if(op.startsWith('block'))ops.push('boxiness(1)');
    return {ops,front:[w,horizontal?d:h],centered:!a,points:rows.length};
  }
  if(!['xy','xz','yz'].includes(op)||xyz.length!==2||rows.length<3||rows.length>24||rows.some(r=>r.length!==2))
    fail('Indica plano,grosor y de 3 a 24 esquinas con dos coordenadas cada una.');
  if(rows.length>3&&rows[0].every((v,k)=>v===rows.at(-1)[k])){
    rows.pop();
    amend('Cierre duplicado del contorno');
  }
  for(let i=0;i<4&&untangle(rows);i++)amend('Cruce en el contorno · reordenados los vértices');
  if(trimSpikes(rows))amend('Vuelta sobre el mismo borde · tramo sin superficie retirado');
  if(removeStraight(rows))amend('Puntos redundantes en una arista recta');
  if(b===0){
    b=inflate?padDepth(rows):1;
    amend('Grosor nulo sustituido por '+b+' cm');
  }
  // Ink is on local +Z. Aim it toward the viewer of the authored
  // plane (+Z front, +Y top, +X right). Reverse the corresponding local
  // coordinate AND its centre so asymmetric world outlines stay in place.
  const contour=op==='yz'?rows.map(([y,z])=>[-z,y]):op==='xz'?rows.map(([x,z])=>[x,-z]):rows;
  const [w,x]=extent(contour.map(r=>r[0])),[h,y]=extent(contour.map(r=>r[1]));
  const center=op==='xy'?[x,y,a]:op==='yz'?[a,y,-x]:[x,a,-y];
  const turn=op==='xy'?[]:[op==='yz'?'rotate(0,90,0)':'rotate(-90,0,0)'];
  return {ops:[call(inflate?'inflate':'extrude',size([w,h,b]),contour.flat().map(metres)),at(center),...turn],
    panel:[w,h,x,y],outline:contour,front:op==='xy'?[w,h]:op==='xz'?[w,b]:[b,h],centered:!center[0],points:rows.length};
}

function copies(suffix,ids,fail,amend,result) {
  if(suffix===undefined)return [];
  const match=suffix.trim().match(/^(row|orbit|grid)\s+([a-zA-Z0-9_,+\-.\s]+)$/);
  if(!match)fail('Solo se admite row N,dx,dy,dz, grid N,M dx,dy,dz ex,ey,ez u orbit N,eje,centro.');
  const [,kind,raw]=match;
  const [n,...args]=raw.trim().split(/\s*,\s*|\s+/);
  // Columns and rows around the place of the stroke: a keyboard, a wall of windows.
  if(kind==='grid'){
    const [m,...steps]=args,most=v=>/^\d{1,2}$/.test(v)&&+v>=1&&+v<=16;
    if(!most(n)||!most(m)||steps.length!==6||!steps.every(x=>decimal.test(x)&&Math.abs(+x)<=5000))
      fail('La rejilla necesita columnas,filas, el paso entre columnas y el paso entre filas en cm.');
    const across=steps.slice(0,3),down=steps.slice(3),wide=+n>1&&across.some(x=>+x),tall=+m>1&&down.some(x=>+x);
    if(!wide&&!tall){
      amend('Rejilla de una sola posición');
      return [];
    }
    // Centred on the middle plane it already holds its own reflection.
    if(result.axisX===0&&[across,down].every(step=>!+step[0]||!+step[1]&&!+step[2]))result.centered=true;
    if(!wide||!tall)return [call('repeat',+(wide?n:m),(wide?across:down).map(metres),1,0,0,0)];
    return [call('repeat',+n,across.map(metres),+m,down.map(metres))];
  }
  if(!/^\d{1,2}$/.test(n)||+n>32)fail('Indica de 2 a 16 repeticiones.');
  if(kind==='row'){
    if(args.length!==3||!args.every(x=>decimal.test(x)&&Math.abs(+x)<=5000))
      fail('La fila necesita tres distancias en cm.');
    if(+n===1||!args.some(x=>+x)){
      amend('Fila de una sola posición');
      return [];
    }
    if(+n<2||+n>16)fail('Indica de 2 a 16 repeticiones.');
    // An axial row running from -x to +x already contains its mirror.
    if(result.axisX!==undefined && +args[1]===0 && +args[2]===0 &&
       Math.abs(2*result.axisX+(+n-1)*Number(args[0]))<1e-8)result.centered=true;
    return [call('repeat',+n,args.map(metres))];
  }
  if(args.length===1)args.unshift('y');
  if(+n<2||+n>16||args.length!==2||!['x','y','z'].includes(args[0])||!ids.has(args[1]))
    fail('La órbita necesita un eje y el nombre de una pieza anterior.');
  return [call('radial',+n,args)];
}

export function drawingProgram(input,edits=[]){
  checkData(input,{maxItems:MAX_PARTS*20});
  const changes=[],rows=drawingRows(input?.draw,changes);
  if(!input||typeof input!=='object'||Object.keys(input).some(k=>!['name','palette','anchors','draw'].includes(k))||
     !Array.isArray(rows)||!rows.length||rows.length>MAX_PARTS)
    problem('/draw','Usa name, palette y anchors opcionales y una lista draw de 1 a '+MAX_PARTS+' trazos.');
  if(typeof input.name!=='string'||!input.name.trim()||input.name.length>80||/[\r\n]/.test(input.name))
    problem('/name','Escribe un nombre de 1 a 80 caracteres.');
  const anchors=drawingAnchors(input.anchors,problem);
  const palette=colors(input.palette,changes),ids=new Map(),keyFor=rowKeys();
  const zyx=depthFirst(rows),flat=planarRows(rows);
  let layer=0;
  const reserved=new Set(rows.filter(v=>typeof v==='string').map(v=>v.trim().split(/[\s*]/,1)[0]));
  const parsed=rows.flatMap((line,i)=>{
    const path='/draw/'+i;
    if(typeof line!=='string'||line.length>512)problem(path,'Usa una línea de hasta 512 caracteres.');
    const [main,...modifiers]=line.split('|');
    const anchored=anchoredRow(main.trim(),anchors,i,problem);
    let content=sectionChain(anchored?.body??main.trim(),changes);
    const ending=/^([a-zA-Z][\w-]{0,47}\*?)(\s+#[\da-fA-F]{6})(\s+[\w-]+(?:@[\w-]+)?\*?\s+[+\d.,\- \t]+):([a-z]+)$/.exec(content);
    if(ending&&SURFACES.includes(ending[4])){
      content=ending[1]+ending[2]+':'+ending[4]+ending[3];
      changes.push('Material desplazado al color · '+ending[1]);
    }
    const short=content.match(/^([a-zA-Z][\w-]*\*?)\s+([\w-]+(?:@[\w-]+\*?)?)\s+([+\-.,\d \t]+)$/);
    if(short&&known(short[2])&&palette.size){
      const color=palette.keys().next().value;
      content=[short[1],color,short[2],short[3]].join(' ');
      changes.push('Sin color · '+short[1]+' usa '+color+', el primero de la paleta');
    }
    const match=content.match(/^([a-zA-Z][\w-]{0,47}(?:[ \t]+[a-zA-Z][\w-]*)*?\*?)\s+((?:[\w-]+(?:@[\w-]+)?|#[\da-fA-F]{6}(?::[a-z]+)?)\*?)\s+([\w-]+(?:@[\w-]+)?\*?)\s+([+\-.,\d \trxyz]+)$/);
    if(!match)problem(path,'Escribe identificador, color, forma y coordenadas numéricas en una línea.');
    let [,name,pigment,op,raw]=match;
    let mirror=name.endsWith('*');
    if(mirror)name=name.slice(0,-1);
    const fail=(reason,paintIndex)=>problem(path,reason,name,paintIndex);
    const amend=reason=>changes.push(reason+' · '+name);
    if(/\s/.test(name)){
      name=name.replace(/\s+/g,'_');
      if(!identifier.test(name))fail('Usa un identificador de hasta 48 caracteres.');
      amend('Espacios en el nombre');
    }
    if(pigment.startsWith('#')){
      const literal=pigment.replace(/\*$/,'');
      const match=literal.match(/^(#[\da-f]{6})(?::([a-z][a-z0-9_-]{0,31}))?$/i);
      if(!match)fail('Usa un color #RRGGBB con un único material opcional.');
      const material=match[2]?.toLowerCase()??'paint';
      const supported=SURFACES.includes(material);
      // A descriptive finish has the same fallback in literal and palette
      // notation. Reject malformed tokens before lowering to workshop text.
      if(!supported)amend('Material «'+material+'» no disponible · se conserva el color con pintura');
      palette.set(literal,[match[1],supported?material:'paint']);
    }
    if(!mirror&&pigment.endsWith('*')&&palette.has(pigment.slice(0,-1))){
      pigment=pigment.slice(0,-1);
      mirror=true;
      amend('Marca de reflejo junto al color');
    }
    if((!palette.has(pigment)||!known(op))&&known(pigment)&&palette.has(op)){
      [op,pigment]=[pigment,op];
      changes.push('Orden de color y forma · '+name);
    }
    if(!mirror&&op.endsWith('*')&&!op.includes('@')&&known(op.slice(0,-1))){
      mirror=true;
      op=op.slice(0,-1);
      amend('Marca de reflejo junto a la forma');
    }
    if(!known(op))fail('Forma desconocida. Usa Y, Z, B, ball, oval, box, cyl, cone, ring, path, ribbon, ribbonxz, ribbonyz, xy, xz, yz, sheet, pad, padxz, padyz, loft, loftz, block, blockz, dot@pieza, stamp@pieza o line@pieza.');
    if(!palette.has(pigment)){
      const matches=[...palette].filter(([,p])=>p[1]===pigment);
      if(matches.length!==1)fail('El color '+pigment+' no está en palette.');
      pigment=matches[0][0];
      amend('Único color del material · '+pigment);
    }
    // A reference always denotes the first declaration. Give subsequent
    // declarations a distinct name without retargeting the relief.
    if(ids.has(name)){
      const root=name.slice(0,44);
      let n=2;while(ids.has(root+'_'+n))n++;
      name=root+'_'+n;
      changes.push('Nombre repetido · '+name);
    }
    const mark=op.match(relief);
    if(mark&&!ids.has(mark[2])&&anchors.has(mark[2])){
      // A point can also name a mounting surface. Only consider solids
      // explicitly centred there. Earlier part IDs always take priority.
      const list=[...ids.values()].filter(r=>r.anchor===mark[2]&&r.peak!==undefined)
        .sort((a,b)=>b.peak-a.peak);
      if(!list.length||list.length>1&&list[0].peak===list[1].peak)
        fail('El punto @'+mark[2]+' necesita una superficie frontal inequívoca. Indica una pieza.');
      op=mark[1]+'@'+list[0].name+mark[3];
      amend('Superficie del punto @'+mark[2]+' → '+list[0].name);
    }
    const [color,material]=palette.get(pigment);
    let coords=numbers(raw,fail,op,amend);
    // A standalone XY oval is a shallow ellipsoid. Unlike a paint
    // modifier its position and full dimensions are in world cm.
    if(op==='oval'){
      if(coords.length===2&&coords[0].length===3&&coords[1].length===2){
        const [x,y,z]=coords[0];
        coords=[[x,y],[z,1],coords[1]];
        amend('Centro del óvalo en XYZ · grosor de 1 cm');
      }
      if(![2,3].includes(coords.length)||!coords.every(pair=>pair.length===2))
        fail('oval requiere X,Y y ancho,alto. También acepta Z,grosor entre ambos.');
      const [x,y]=coords[0],[z,d]=coords.length===3?coords[1]:[0,1];
      if(d<0)fail('Usa un grosor positivo.');
      coords=[[x,y,z],[...coords.at(-1),d||1]];
      op='ball';
      amend('Óvalo XY convertido a un elipsoide de '+(d||1)+' cm de grosor');
    }
    const {suffix,ops:ink,holes}=drawingInk(modifiers,palette,fail,op,coords,amend);
    if(flat&&['xy','pad'].includes(op)&&coords.length>=3&&coords.every(p=>p.length===2)){
      // Preserve every XY point. Use a shallow bas-relief, separating
      // layers just enough to avoid coplanar faces. No supplied Z moves.
      const depth=op==='pad'?padDepth(coords):1, z=round(.25*layer++-depth/2);
      const points=[...new Map(coords.map(p=>[p.join(','),p])).values()];
      if(points.length===2){
        op='path';
        coords=points.map(([x,y])=>[x,y,z,1]);
        amend('Contorno sin área convertido en un trazo de 1 cm a Z='+z);
      }else{
        coords.unshift([z,depth]);
        amend('Contorno plano sin profundidad · Z='+z+' cm y grosor '+depth+' cm');
      }
    }
    if(sections.has(op)&&coords.length>=4&&coords.length<=16&&coords.length%2===0&&coords.every(p=>p.length===3)){
      coords=coords.filter((_,i)=>!(i%2)).map((p,i)=>p.concat(coords[i*2+1]));
      amend('Centros y medidas agrupados por parejas');
    }
    if(zyx&&op==='Z'){
      for(const point of coords)[point[0],point[2]]=[point[2],point[0]];
      amend('Profundidad en la primera columna · Z,Y,X → X,Y,Z');
    }
    const build=(id,kind,points)=>{
      // Keep a second, addressable version only when a revision needs
      // unambiguous IDs. The original JSON stays available verbatim.
      const knots=anchored?.op===kind?anchored.source:points.map(tuple=>tuple.join(',')).join(' ');
      const source=[pigment,kind,knots].join(' ')+
        modifiers.map(m=>' | '+m.trim()).join('');
      const result=form(kind,points,fail,amend,ids);
      const [,shape,parent]=kind.match(relief)??[null,kind];
      const pattern=copies(suffix,ids,fail,amend,result);
      if(holes.length&&result.boxSize){
        result.ops[0]=panelBox(result.boxSize);
        result.panel=result.boxSize.slice(0,2);
      }
      const cuts=throughHoles(holes,result.panel,fail,result.outline,amend);
      const keys=keyFor(shape,points,[color,material,...cuts,...ink,...pattern],ids.get(parent));
      const ops=[...result.ops,...cuts,call('paint',color),call('material',material),...ink,...pattern];
      const anchor=anchored?.source.match(/^@([\w-]+)(?=[\s,]|$)/)?.[1];
      const row={...result,...keys,ops,name:id,mirror,parent,source,sources:[i],anchor};
      ids.set(id,row);
      return row;
    };
    // Six numbers per stop give a centre and three full dimensions.
    // Keep every measurement as a stack of editable solids, not a loft
    // that silently discards one dimension. Keep the first ID addressable.
    if(sections.has(op)&&coords.length<=8&&coords.every(p=>p.length===6)){
      amend('Centros y tres medidas · '+coords.length+' volúmenes independientes');
      let n=1;
      return coords.map((v,k)=>{
        let id=name;
        if(k)do{id=name.slice(0,43)+'_'+(++n);}while(ids.has(id)||reserved.has(id));
        return build(id,op==='B'?'box':op==='Z'?'ball':'cyl',[v.slice(0,3),v.slice(3)]);
      });
    }
    return build(name,op,coords);
  });
  if(parsed.length>MAX_PARTS)problem('/draw','El dibujo supera el límite de '+MAX_PARTS+' piezas.');
  const kept=drawingLines(parsed,changes);
  const mirrors=kept.filter(r=>r.mirror).length,points=kept.reduce((n,r)=>n+r.points,0);
  const sourceRows=kept.map(row=>row.sources);
  const lines=kept.map(({name,ops,mirror})=>name+'='+ops.join(' | ')+(mirror?' | mirror(x)':''));
  const program=lines.join('\n')+'\npaintMode(palette)';
  if(program.length>16000||lines.some(s=>s.length>512))problem('/draw','El dibujo supera el límite del taller. Reduce el número de puntos.');
  edits.push(...changes);
  const revision=kept.map(r=>r.name+(r.mirror?'* ':' ')+r.source);
  const reviewDraw=revision.length!==input.draw.length||revision.some((line,i)=>line!==input.draw[i])?revision:undefined;
  const links=Object.fromEntries([...anchors].filter(([,p])=>p.rows.length));
  return {name:input.name,program,free:{strokes:rows.length,rows:lines.length,mirrors,points,sourceRows,
    ...(Object.keys(links).length?{anchors:links}:{}),...(reviewDraw?{reviewDraw}:{})}};
}
