// Named XYZ coordinates are aliases for points, never a scene hierarchy.
// There is no expression evaluator, implicit anatomy or lookup by subject.
const key=/^[A-Za-z][\w-]{0,31}$/;
const decimal=/^[+-]?(?:\d+(?:\.\d{0,3})?|\.\d{1,3})$/;
const stroke=/^(?:Y|B|Z|path|ribbon(?:xz|yz)?)$/;
const shape=/^(?:ball|box|cyl|cone|ring)$/;

export function drawingAnchors(input,problem){
  const anchors=new Map();
  if(input===undefined)return anchors;
  if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).length>48)
    problem('/anchors','Usa un mapa de hasta 48 puntos con nombre.');
  for(const [name,value] of Object.entries(input)){
    if(!key.test(name))problem('/anchors','Usa nombres ASCII de 1 a 32 caracteres.');
    const xyz=typeof value==='string'?value.trim().split(/\s*,\s*/):value;
    if(!Array.isArray(xyz)||xyz.length!==3||!xyz.every(n=>(typeof n==='number'||typeof n==='string')&&
      decimal.test(String(n))&&Math.abs(Number(n))<=5000))
      problem('/anchors/'+name,'El punto '+name+' requiere tres coordenadas numéricas en cm.');
    anchors.set(name,{xyz:xyz.map(Number),rows:[]});
  }
  return anchors;
}

// Only the first three values of a stroke knot or a primitive centre can
// point to an anchor. Surface marks keep their independent local UV space.
export function anchoredRow(line,anchors,index,problem){
  if(!/\s@/.test(line))return;
  const [name,color,op,...fields]=line.replace(/\s*,\s*/g,',').split(/\s+/);
  const fail=reason=>problem('/draw/'+index,reason,name);
  if(!shape.test(op)&&!stroke.test(op))fail('Usa puntos en path, ribbon, Y, Z, B o en el centro de un sólido.');
  const expanded=fields.map((s,i)=>{
    if(!s.startsWith('@'))return s;
    if(i>0&&shape.test(op))fail('Un sólido solo acepta un punto en el centro.');
    const [id,...sizes]=s.slice(1).split(',');
    if(!key.test(id)||!anchors.has(id))fail('Falta el punto '+s.split(',')[0].slice(0,34)+' en anchors.');
    const point=anchors.get(id);
    if(point.rows.at(-1)!==index)point.rows.push(index);
    return [...point.xyz,...sizes].join(',');
  });
  const body=[name,color,op,...expanded].join(' ');
  if(body.length>1024)fail('Reduce el número de puntos en el trazo.');
  return {body,op,source:fields.join(' ')};
}
