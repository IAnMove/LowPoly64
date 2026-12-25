// Vector paint is just numeric data on the author's own primitive.
// Positions run from -100 to 100. Sizes are percentages of a full span.
// The workshop expects normalized half-spans for strokes and ovals.
const decimal=/^[+-]?(?:\d+(?:\.\d{0,3})?|\.\d{1,3})$/;
const percent=(v,i)=>+(v/(i?50:100)).toFixed(7);

// Some authors use actual XYZ landmarks for ink. Only accept triples on
// unrotated primitives or stroke knots with an unambiguous XY projection.
// A pair is always local, even when it happens to match a world point.
function worldPaint(op,args,kind,coords,amend,fail) {
  if(op==='border')return;
  const points=args.slice(op==='ink'?1:0,op==='oval'?1:undefined).map(s=>s.split(','));
  if(!points.length||!points.every(t=>t.length===3&&t.every(v=>decimal.test(v)&&Math.abs(+v)<=5000)))return;
  let frame;
  if(['ball','box','cyl','cone','ring'].includes(kind)&&coords.length===2&&coords[0].length===3){
    frame=[0,1].map(k=>[coords[0][k],coords[1][k]??coords[1][0]]);
  }else if(['path','ribbon'].includes(kind)&&coords.every(p=>p.length>=3)){
    frame=[0,1].map(k=>{
      const a=Math.min(...coords.map(p=>p[k]-(p[3]??1)/2)),b=Math.max(...coords.map(p=>p[k]+(p[3]??1)/2));
      return [(a+b)/2,b-a];
    });
  }
  if(!frame||frame.some(([,size])=>!(size>0)))fail('Indica la tinta en el espacio local de la pieza.');
  const xy=points.flatMap(t=>frame.map(([c,d],k)=>((Number(t[k])-c)*200/d).toFixed(3)));
  if(xy.some(v=>Math.abs(+v)>100))fail('La proyección de la tinta cae fuera de la pieza.');
  amend('Tinta proyectada desde XYZ a la superficie frontal');
  return op==='ink'?[args[0],...xy]:op==='oval'?[...xy,...args.slice(1)]:xy;
}

export function drawingInk(modifiers,palette,reject,kind,coords,amend) {
  const ops=[],holes=[],colors=new Set();
  let suffix;
  for(const [index,field] of modifiers.entries()){
    const fail=reason=>reject(reason,index);
    const [op,name,...args]=field.trim().split(/\s+/);
    if(op==='hole'){
      holes.push([name??'',...args]);
      continue;
    }
    if(op==='row'||op==='orbit'||op==='grid'){
      if(suffix!==undefined)fail('Indica una sola repetición por trazo.');
      suffix=field;
      continue;
    }
    if(!['ink','fill','oval','border'].includes(op))
      fail('Usa ink, fill, oval o border para pintar y row, grid u orbit para repetir.');
    const hex=palette.get(name)?.[0]??name;
    if(!/^#[\da-f]{6}$/i.test(hex))fail('La tinta necesita un color #RRGGBB o un color de palette.');
    colors.add(hex.toLowerCase());
    if(ops.length>=12||colors.size>6)fail('Usa como máximo 12 marcas y 6 tintas por pieza.');
    // A row of explicitly comma-separated pairs contains no scalar
    // stroke width. Never reinterpret an invalid width or an XYZ tuple.
    if(op==='ink'&&args.length>=2&&args.length<=12&&args.every(word=>{
      const pair=word.split(',');
      return pair.length===2&&pair.every(s=>decimal.test(s));
    })){
      args.unshift('3');
      amend('Línea sin grosor · 3 %');
    }
    const mapped=worldPaint(op,args,kind,coords,amend,fail);
    const words=(mapped??args).join(' ').trim().split(/\s*,\s*|\s+/);
    if(words.some(n=>!decimal.test(n)||Math.abs(+n)>100))
      fail('La tinta usa coordenadas locales de −100 a 100 y medidas en porcentajes.');
    const values=words.map(Number);
    const n=values.length;
    const validSize=v=>v>=.5&&v<=100;
    if(op==='border'){
      if(n===1)values.push(0);
      if(values.length!==2||!validSize(values[0])||values[1]<0||values[0]+values[1]>50)
        fail('border color grosor,distancia · La suma no puede superar el 50 %.');
    }else if(op==='fill'){
      if(n<6||n>24||n%2)fail('fill color u,v u,v u,v … admite de 3 a 12 esquinas.');
    }else if(op==='ink'){
      if(n<5||n>25||!(n%2)||!validSize(values[0]))fail('ink color grosor u,v u,v … admite de 2 a 12 puntos.');
    }else if(n!==4||!values.slice(2).every(validSize)){
      fail('oval color u,v ancho,alto · Usa dos medidas positivas.');
    }
    const normalized=values.map((v,i)=>percent(v,op==='oval'?i>1:op==='ink'&&i===0));
    ops.push(op+'('+[hex,...normalized].join(',')+')');
  }
  return {suffix,ops,holes};
}
