import { tint } from './kit.js';

// Tables and seats share the contact dimensions of the regular props.
// Rails and feet sit inside that footprint even on very narrow benches.
export function joinery(k,spec,t,[w,h,d]){
  const {kind}=spec,chair=kind==='chair';
  const timber=spec.material??'timber',c=spec.color??t.wood;
  const edge=tint(c,.62),trim=spec.trim??t.metal;
  const r=Math.min(w*.052,d*.073,h*.084);
  const a=w*.5-r*1.86,b=d*.5-r*1.75;
  k.box('Tablero',[0,h*.945,0],[w,h*.11,d],c,[timber,1,1,{finish:spec.finish,part:true}]);
  for(const s of [-1,1]){
    k.box('Travesaño',[0,h*.81,b*s],[2*a,h*.18,r*1.39],edge,'boards');
    k.box('Canto',[0,h*.862,b*s],[2*a,h*.036,r*1.54],trim,'patina');
    k.box('Tirante',[s*a,h*.27,0],[r*1.24,h*.076,b*2],edge,timber);
    for(const z of [-b,b]){
      k.box('Pata',[s*a,.449*h,z],[r*1.57,.891*h,r*1.57],c,'boards');
      k.box('Zapata',[s*a,h*.073,z],[r*1.87,h*.146,r*1.87],edge,'boards');
      k.box('Clavo',[s*a,.778*h,z],[r*1.69,h*.047,r*1.69],trim,'patina');
    }
    if(chair)k.box('Larguero',[s*a,h*1.65,-b],[r*1.42,h*1.52,r*1.42],c,timber);
  }
  if(chair)k.box('Respaldo',[0,2.01*h,-b],[2*a,h*.74,r],c,'damask');
  if(!chair)k.box('Barra',[0,h*.279,0],[a*2,r*1.37,r*1.37],edge,timber);
}

export function crossing(k,spec,t,[w,h,d]){
  const stone=spec.material==='ashlar'||spec.material==='stone';
  const surface=spec.material??'timber';
  const c=spec.color??(stone?t.stone:t.wood);
  const edge=spec.trim??(stone?t.deep:t.metal);
  // Same walkable Y and free width as bridge contact calculations.
  const floor=h*(.227/1.14);
  k.box('Calzada',[0,floor*.52,0],[w*.996,floor*.96,d],c,
    [stone?'setts':surface,Math.min(4,Math.max(1,Math.ceil(w/4))),Math.min(4,Math.max(1,Math.ceil(d/4))),{part:true,finish:spec.finish}]);
  const r=Math.min(.037*w,.039*d,h*.119);
  const tall=h>.71;
  for(const s of [-1,1]){
    const x=(w*.5-r)*s;
    k.box('Borde',[x,floor*.524,0],[r*2,floor*1.048,d],tint(c,.74),surface);
    if(stone&&tall){
      k.box('Pretil',[x,h*.547,0],[r*1.43,h*.801,d*.995],c,['ashlar',3,1]);
      k.box('Remate',[x,h*.936,0],[r*1.89,h*.128,d],edge,'ashlar');
    }else if(tall){
      k.box('Pasamanos',[x,h*.88,0],[r*1.11,h*.094,d],edge,'boards');
      k.box('Barandal',[x,h*.61,0],[r*.83,h*.057,d],c,'timber');
    }
    for(const j of [-1,0,1]){
      const z=j*(d*.5-r);
      k.box('Pilar',[x,h*.479,z],[r*1.73,h*.958,r*1.73],c,surface);
      k.box('Tachón',[x,h*.925,z],[r*1.886,h*.15,r*1.886],edge,stone?'ashlar':'patina');
    }
  }
}
