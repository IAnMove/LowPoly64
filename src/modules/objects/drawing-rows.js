// Some models tokenize each line into a flat list of strings. Only regroup
// it when every header and coordinate boundary is syntactically explicit.
const tuple=/^[+\-.\d,]+$/;
export function drawingRows(draw,changes) {
  if(!Array.isArray(draw)||!draw.length||!draw.every(t=>typeof t==='string' && !/\s/.test(t)))return draw;
  const rows=[];
  for(let i=0;i<draw.length;){
    const start=i;
    i+=3;
    while(i<draw.length&&tuple.test(draw[i]))i++;
    if(i<=start+3)return draw;
    rows.push(draw.slice(start,i).join(' '));
  }
  changes.push('Coordenadas agrupadas en '+rows.length+' trazos');
  return rows;
}

// A section chain may contain another shape label before a knot.
// Only rejoin a strictly monotone series on one axis. Keep the initial
// section type because one loft has a single cross-section convention.
export function sectionChain(text,changes){
  const words=text.split(/\s+/);
  const [id,pigment,op]=words;
  if(!['Y','B','Z'].includes(op)||words.length>18||!words.slice(3).some(s=>/^[YBZ]$/.test(s)))return text;
  const axis=op==='Z'?2:1,knots=[];
  let pending=false,step=0,previous;
  for(const word of words.slice(3)){
    if(/^[YBZ]$/.test(word)){
      if(!knots.length||pending||(word==='Z')!==(op==='Z'))return text;
      pending=true;
      continue;
    }
    const point=word.split(',');
    if(point.length!==5||point.some(n=>!tuple.test(n)||!Number.isFinite(+n)))return text;
    const level=+point[axis];
    if(previous!==undefined){
      const direction=Math.sign(level-previous);
      if(!direction||step&&direction!==step)return text;
      step=direction;
    }
    knots.push(word);previous=level;pending=false;
  }
  if(pending||knots.length>8||knots.length<2)return text;
  changes.push('Secciones de un mismo eje agrupadas como '+op+' · '+id);
  return [id,pigment,op,...knots].join(' ');
}

// Occasionally every Z profile has been written depth-first instead of
// XYZ. Require agreement across the drawing and at least two impossible
// profiles before changing any axis. A single ambiguous profile is an error.
export function depthFirst(rows) {
  let profiles=0,invalid=0;
  for(const row of rows) {
    if(typeof row!=='string'||row.length>512)return false;
    const match=row.split('|',1)[0].trim().match(/\sZ\s+([+\-.,\d \t]+)$/);
    if(!match)continue;
    const stops=match[1].trim().split(/\s+/).map(s=>s.split(',').map(Number));
    if(stops.length<2||stops.some(p=>p.length!==5||p.some(x=>!Number.isFinite(x))))return false;
    const span=axis=>{
      const values=stops.map(p=>p[axis]);
      return Math.max(...values)-Math.min(...values);
    };
    if(stops.some(([x],i)=>i&&x<=stops[i-1][0])||span(0)<=2*Math.max(span(2),span(1)))return false;
    if(new Set(stops.map(p=>p[2])).size<stops.length)invalid++;
    profiles++;
  }
  return invalid>=2&&invalid*2>profiles;
}

// A chat model can deliver a stack of XY paths with no depth header.
// Require repeated evidence: several whole rectangles and unusable
// depths, or three impossible headers in a set of polygonal outlines.
// A single rectangle could be a valid triangle with a (z,depth) prefix.
export function planarRows(rows){
  let rectangles=0,invalid=0,polygons=0,negative=0;
  for(const row of rows){
    if(typeof row!=='string'||row.length>512)return false;
    const match=row.split('|',1)[0].trim().match(/\s(?:pad|xy)\s+([+\-.,\d \t]+)$/);
    if(!match)continue;
    const t=match[1].trim().split(/\s+/).map(s=>s.split(',').map(Number));
    if(t.some(p=>p.length!==2||p.some(x=>!Number.isFinite(x))))return false;
    if(t[0][1]<=0)invalid++;
    if(t.length>=4){
      polygons++;
      if(t[0][1]<0)negative++;
    }
    if(t.length===4&&t[0][0]!==t[2][0]&&t[0][1]!==t[2][1]&&
      t.every(([x,y],i)=>{const [u,v]=t[(i+1)%4];return (x===u)!==(y===v);}))rectangles++;
  }
  return (rectangles>=3&&invalid>=2)||(polygons>=4&&negative>=2&&invalid>=3);
}

export function padDepth(points){
  const spans=[0,1].map(axis=>{
    const values=points.map(p=>p[axis]);
    return Math.max(...values)-Math.min(...values);
  });
  return Math.max(1,Math.min(32,Math.round(.48*Math.min(...spans))));
}

// Collapse only a point on the segment between its two neighbours.
// Keep reversals, because they can indicate a genuinely invalid outline.
export function removeStraight(points){
  let changed=false;
  for(let i=0;i<points.length&&points.length>3;){
    const [x,y]=points[i], [u,v]=points[(i+1)%points.length], [s,t]=points[(i+2)%points.length];
    if(Math.abs((x-u)*(t-v)-(y-v)*(s-u))<1e-8 && (x-u)*(s-u)+(y-v)*(t-v)<=0){
      points.splice((i+1)%points.length,1);
      changed=true;
      i=0;
    }else i++;
  }
  return changed;
}

// A straight out-and-back segment encloses no area. Removing the
// endpoint of the spike preserves the signed area and all real edges,
// including the short remainder when the return ends part way along it.
export function trimSpikes(points){
  let changed=false;
  for(let i=0;i<points.length&&points.length>3;){
    const [x,y]=points[i], [u,v]=points[(i+1)%points.length], [s,t]=points[(i+2)%points.length];
    if((x!==s||y!==t)&&(x-u)*(t-v)===(y-v)*(s-u)&&(x-u)*(s-u)+(y-v)*(t-v)>0){
      points.splice((i+1)%points.length,1);
      changed=true;
      i=0;
    }else i++;
  }
  return changed;
}

// Two crossing edges can be untangled by reversing the intervening chain
// (2-opt). Keep every vertex. Collinear or touching edges remain errors.
export function untangle(points) {
  const turn=([a,b],[x,y],[u,v])=>(x-a)*(v-b)-(y-b)*(u-a);
  const n=points.length;
  for(let i=0;i<n;i++)for(let j=i+2;j<n;j++){
    const a=points[i],b=points[(i+1)%n],c=points[j],d=points[(j+1)%n];
    if(turn(a,b,c)*turn(a,b,d)>=-1e-10 || turn(c,d,a)*turn(c,d,b)>=-1e-10)continue;
    points.splice(i+1,j-i,...points.slice(i+1,j+1).reverse());
    return true;
  }
  return false;
}

// Keys are based on the actual shape, coordinates, support and colour.
// Intern parent keys to keep a deep chain of projected dots linear in size.
export function rowKeys() {
  const keys=new Map();
  function intern(...data){
    const key=JSON.stringify(data);
    if(!keys.has(key))keys.set(key,keys.size);
    return keys.get(key);
  }
  return (op,t,paint,support)=>{
    let reverse;
    const flip=([x,...rest])=>[-x,...rest];
    const [center,...rest]=t;
    if(['Y','Z','B','path'].includes(op)||op.startsWith('ribbon'))reverse=t.map(flip);
    else if(op==='sheet'||op==='xy'||op==='xz'||op==='pad'||op==='padxz'||op==='line')reverse=[center,...rest.map(flip)];
    else if(['dot','stamp','loft','loftz','block','blockz','yz','padyz'].includes(op))reverse=[flip(center),...rest];
    else{
      const data=t.flat();
      data[0]*=-1;
      if(data.length===9){data[7]*=-1;data[8]*=-1;}
      reverse=data;
      t=t.flat();
    }
    return {
      key:intern(op,t,paint,support?.key),
      reflected:intern(op,reverse,paint,support?.reflected),
    };
  };
}

export function drawingLines(rows,changes) {
  const explicit=new Set(rows.map(r=>r.key));
  const kept=new Map();
  const parents=new Set(rows.map(r=>r.parent));
  for(const row of rows){
    if(row.mirror && (row.centered || explicit.has(row.reflected))){
      row.mirror=false;
      changes.push('Reflejo ya presente · '+row.name);
    }
    const prior=kept.get(row.key);
    if(prior && (prior.mirror||row.mirror) && !parents.has(row.name)){
      // The unmirrored stroke is already one half of the same pair.
      prior.mirror=true;
      prior.sources.push(...row.sources);
      changes.push('Trazo coincidente · '+row.name+' ya está en '+prior.name);
      row.repeated=true;
    }else kept.set(row.key,row);
  }
  return rows.filter(r=>!r.repeated);
}
