// Compact numeric notation for the same forms as the JSON editor.
// No expression evaluation. Tuples have fixed widths and bounded lengths.
export function formStatement(name, op, args, numbers, fail) {
  function tuples(items, width, minimum, maximum, note) {
    if (items.length % width || items.length < minimum*width || items.length > maximum*width)
      fail(op + ' expects ' + minimum + '..' + maximum + ' tuples ' + note + '.');
    const values = numbers(items);
    return Array.from({ length: values.length/width }, (_, i) => values.slice(i*width, (i+1)*width));
  }
  if (op === 'shoe') {
    // A flat tread, a projecting toe and a narrower ankle. Varying the
    // instep curve and heel depth covers slippers through high boots.
    const [w,h,d,rise=.37,ankle=.65]=numbers(args);
    if(args.length<3||args.length>5||rise<0||rise>1||ankle<.2||ankle>1)
      fail('Use shoe(w,h,d[,rise,ankle]) with rise in 0..1 and ankle in .2..1.');
    const round=n=>+n.toFixed(5);
    const arch=.28+rise*.42;
    const ring=(y,x,z)=>[round(y),x,round(z),0,round((z-1)*.44)];
    return {name,shape:'loft',size:[w,h,d],material:'leather',boxiness:.42,sections:[
      ring(0,.944,.965),ring(.112,1,1),ring(arch*.65,.98,.91+ankle*.075),
      ring(arch,.92,.16+ankle*.84),ring(arch+.38*(1-arch),.866,ankle),
      ring(.91,.926,.06+ankle*.94),ring(1,.943,.1+ankle*.9),
    ]};
  }
  if (op === 'portrait') {
    // All eight rings are editable. A lower jaw, fuller cheek and receding
    // brow are independent dimensions, not a choice between head assets.
    const [w,h,d,jaw=.48,cheek=.42,boxiness=.29]=numbers(args);
    if(args.length<3||args.length>6||jaw<0||jaw>1||cheek<0||cheek>1||boxiness<0||boxiness>1)
      fail('Use portrait(w,h,d[,jaw,cheek,boxiness]) with traits between 0 and 1.');
    const row=(t,x,z,v)=>[t,+x.toFixed(5),+z.toFixed(5),0,+v.toFixed(5)];
    return {name,shape:'loft',size:[w,h,d],boxiness,material:'skin',sections:[
      row(0,.27+.32*jaw,.39+.18*jaw,.18-.06*jaw),
      row(.115,.5+.38*jaw,.73+.095*jaw,.084),
      row(.273,.72+.22*jaw+.06*cheek,.881,.049),
      row(.404,.91+.09*cheek,.961,.018),
      row(.575,1,1,0),
      row(.741,.978,.986,-.018),
      row(.908,.818,.85,-.046),
      row(1,.443,.512,-.052),
    ]};
  }
  // Explicit top scale. Leave the established three-argument taper
  // on its original mesh path, including its original appearance.
  if (op==='taper' && args.length===4) {
    const [w,h,d,top]=numbers(args);
    if(top<.01 || top>1) fail('Use taper(w,h,d,top). Top scale .01..1.');
    return {name,shape:'loft',size:[w,h,d],boxiness:1,sections:[[0,1,1,0,0],[1,top,top,0,0]]};
  }
  if (op === 'form') {
    // Smooth silhouette with an asymmetric shoulder, a soft lower edge
    // and an optional forward sweep. Store ordinary, editable loft rows.
    const [w,h,d,base=.6,top=.6,bend=0,boxiness=0]=numbers(args);
    if (![3,5,6,7].includes(args.length) || boxiness<0 || boxiness>1 || base<0 || base>2 || top<0 || top>2 || Math.abs(bend)>1)
      fail('Use form(w,h,d,base,top[,bend,boxiness]). End widths 0..2 relative to the middle. Forward bend -1..1. Boxiness 0..1.');
    const end=(v)=>Math.max(.01,v);
    const round=n=>+n.toFixed(5);
    const sections=[0,.18,.5,.82,1].map((t,i)=>{
      const r=[end(base),.59+.41*base,1,.59+.41*top,end(top)][i]/Math.max(1,base,top);
      const z=round(bend*(1-t)*(1-t));
      return [t,round(r),round(r*(1-.18*Math.abs(2*t-1)*(1-r))),0,z];
    });
    return {name,shape:'loft',size:[w,h,d],sections,...(boxiness?{boxiness}:{})};
  }
  if (op === 'profile') {
    // Relative radii at even heights. The widest section defines the
    // requested width and depth, including when no input radius is 1.
    const size=numbers(args.slice(0,3)), radii=numbers(args.slice(3));
    if (radii.length<3 || radii.length>12 || Math.max(...radii)<=0 || radii.some(r=>r<0 || r>1))
      fail('Use profile(w,h,d,r0,r1,r2,...) with 3..12 radii from 0 to 1.');
    const max=Math.max(...radii);
    return {name,shape:'lathe',size,profile:radii.map((r,i)=>[r/max,i/(radii.length-1)]),
      ...(radii[0]?{capBottom:true}:{}),...(radii.at(-1)?{capTop:true}:{})};
  }
  if (op === 'curve') {
    const [diameter]=numbers(args.slice(0,1));
    return {name,shape:'sweep',path:tuples(args.slice(1),3,2,16,'[x,y,z] after diameter').map(p=>[...p,diameter])};
  }
  if (op === 'spot' || op === 'stud') {
    if (args.length!==5 && args.length!==6) fail('Use spot(parent,u,v,width,height[,depth]).');
    const [u,v,w,h,d]=numbers(args.slice(1));
    return {name,shape:'sphere',size:[w,h,d ?? Math.max(.01,Math.min(w,h)*.6)],
      attach:{to:args[0],face:'front',align:[u,v],surface:true,center:true,...(op==='stud'?{nearest:true,copy:1}:{})}};
  }
  if (op === 'stroke' || op === 'trace') {
    if (args.length<6) fail('Use stroke(parent,width,u,v,u,v,...).');
    return {name,shape:'stroke',...(op==='trace'?{trace:true}:{}),on:args[0],width:numbers([args[1]])[0],
      points:tuples(args.slice(2),2,2,12,'[u,v] after parent and width')};
  }
  if (op === 'band') {
    if (args.length !== 3 && args.length !== 4) fail('Use band(parent,low,high[,thickness]).');
    const [low, high, thickness] = numbers(args.slice(1));
    return { name, shape: 'band', on: args[0], range: [low,high], ...(thickness != null ? {thickness} : {}) };
  }
  if (op === 'tube') {
    return { name, shape: op, wall: numbers(args.slice(0,1))[0], path: tuples(args.slice(1),4,2,16,'[x,y,z,diameter] after wall thickness') };
  }
  if (op === 'brush' || op === 'ribbon' || op === 'ribbonxz' || op === 'ribbonyz') {
    const flat = op !== 'brush';
    const rows = tuples(args, flat ? 5 : 4, 2, 16, flat ? '[x,y,z,width,depth]' : '[x,y,z,diameter]');
    const brush = flat ? { depths:rows.map(p=>p[4]) } : {};
    if (op.length > 6) brush.plane = op.slice(6);
    return { name, shape:'sweep', path:rows.map(p=>p.slice(0,4)), brush };
  }
  if (op === 'sweep') {
    return { name, shape: op, path: tuples(args, 4, 2, 16, '[x,y,z,diameter]') };
  }
  if (op === 'beam' || op === 'rod') {
    const end=op==='rod' && [4,6,8].includes(args.length);
    const extra=end ? {endWidth:numbers([args.pop()])[0]} : {};
    if (args.length === 7) {
      const coords = numbers(args);
      return { name, shape: op, from: coords.slice(0,3), to: coords.slice(3,6), width: coords[6], ...extra };
    }
    if (args.length!==3 && args.length!==5)
      fail('Use rod(a,b,width), rod(a,face,b,face,width) or rod(x,y,z,x,y,z,width).');
    const endpoint=(id,face='center')=>{
      const [to,copy]=id.split('@');
      return {to,face,...(copy?{copy:Number(copy)}:{})};
    };
    const [a,faceA,b,faceB]=args.length===3 ? [args[0],undefined,args[1]] : args;
    return {name,shape:op,from:endpoint(a,faceA),to:endpoint(b,faceB),width:numbers([args.at(-1)])[0],...extra};
  }
  if (!['lathe','loft','loft5','extrude','inflate'].includes(op)) return;
  const part = { name, shape: op === 'loft5' ? 'loft' : op, size: numbers(args.slice(0,3)) };
  if (op === 'inflate') { part.shape='extrude'; part.inflate=true; }
  const rows = args.slice(3);
  if (op === 'lathe') part.profile = tuples(rows, 2, 3, 12, '[radius,height] after width,height,depth');
  else if (part.shape === 'extrude') part.outline = tuples(rows, 2, 3, 48, '[x,y] after width,height,depth');
  else part.sections = tuples(rows, op === 'loft' ? 3 : 5, 2, 8, '[y,width,depth] or loft5 with dx,dz');
  return part;
}

// Compact fitted volumes. These expand to standard workshop parts.
// Disc diameter and plaque width/height are in metres in the face plane.
export function faceShape(name,op,args,parts,values,fail) {
  if(op==='drape') {
    const [target,...params]=args;
    const support=parts.find(p=>p.name===target);
    const [drop=.76,sweep=0,volume=.36,lean=0]=values(params);
    const lift=.08+.22*volume;
    if(!support?.size || support.rotation?.some(Boolean) || support.repeat || support.mirror || support.radial ||
       params.length>4 || drop<.5 || drop>2 || Math.abs(sweep)>1 || volume<0 || volume>1 || Math.abs(lean)>1)
      fail('Use drape(parent,drop,sweep[,volume,lean]) on an earlier upright shape. Drop .5..2, sweep and lean -1..1, volume 0..1.');
    // A shell with a long back, a shorter curved front rim and an off-axis
    // crown. Fractional lengths keep the opening clear as the core grows.
    const [w,h,d]=support.size;
    const f=n=>+n.toFixed(5);
    const row=(dy,rx,rz,x,z)=>[f((drop+dy)/(drop+lift)),rx,rz,f(x*sweep),f(z+lean*.19*dy)];
    const boxiness=['box','bevel'].includes(support.shape)?.88:support.boxiness;
    return {name,shape:'loft',size:[f(w*1.14),f(h*(drop+lift)),f(d*1.15)],
      ...(boxiness?{boxiness}:{}),attach:{to:target,face:'top'},at:[0,f(-drop*h),f(-.012*d)],
      sections:[
        row(-drop,.71,.22,-.04,-.365),
        row(-.44,.95,.55,-.024,-.214),
        row(-.34,1,.77,-.022,-.095),
        row(-.255,1,.995,-.018,.012),
        row(-.1,.974,1,.008,.012),
        row(lift*.1,.906,.91,.021,.01),
        row(lift*.74,.634,.62,.139,-.04),
        row(lift,.313,.32,.23,-.072),
      ]};
  }
  const [to,face,...params]=args;
  const [u,v,w,h,d]=values(params);
  const orient={front:[90,0,0],back:[-90,0,0],left:[0,0,90],right:[0,0,-90],top:[0,0,0],bottom:[180,0,0]};
  if(!Object.hasOwn(orient,face) || params.length!==4 && !(op==='tile' && params.length===5))
    fail('Use disc(parent,face,u,v,diameter,depth) or tile(parent,face,u,v,width,height[,depth]).');
  const attach={to,face,align:[u,v],surface:true,pad:op};
  if(op==='disc') return {name,shape:'cylinder',size:[w,h,w],rotation:orient[face],attach};
  const t=d??+Math.max(.01,Math.min(.06,.11*Math.min(w,h))).toFixed(5);
  const size=face==='left'||face==='right'?[t,h,w]:face==='top'||face==='bottom'?[w,t,h]:[w,h,t];
  return {name,shape:'box',size,attach};
}
