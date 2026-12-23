// Wings drawn as a flat outline that leans back from the shoulder, with a
// thicker arm on top. The three kinds are named after how they are built.
export const wingKinds=['feather','bat','bug'];

const kinds={
  // Fingers end in points and the skin between them hangs in curves.
  bat:{outline:[[0,.16],[.16,.42],[.38,.74],[.66,.66],[1,.2],[.86,.1],[.77,-.34],[.64,-.12],[.5,-.52],[.36,-.24],[.2,-.5],[.12,-.26],[0,-.2]],
    arm:[[0,.02,.13],[.38,.7,.1],[.66,.64,.07],[1,.2,.03]],fingers:[[[.38,.7],[.77,-.34]],[[.38,.7],[.5,-.52]]],tip:[[.38,.7],[.4,.96]]},
  // Long flight feathers fan out under a shorter row.
  feather:{outline:[[0,.22],[.3,.6],[.66,.72],[1,.62],[1.02,.5],[.84,.4],[.95,.24],[.92,.12],[.74,.14],[.8,-.08],[.74,-.18],[.58,-.04],[.6,-.28],[.52,-.36],[.4,-.18],[.38,-.42],[.28,-.46],[.2,-.24],[0,-.2]],
    cover:[[0,.24],[.3,.62],[.64,.74],[.78,.62],[.66,.44],[.6,.3],[.48,.28],[.42,.1],[.3,.12],[.24,-.06],[.12,.02],[0,-.06]],arm:[[0,.12,.14],[.3,.58,.13],[.66,.7,.07]]},
  // Two rounded leaves, the upper one larger.
  bug:{outline:[[0,.04],[.2,.42],[.5,.8],[.8,.94],[.97,.82],[.98,.56],[.8,.28],[.5,.08],[.2,0]],
    lower:[[0,0],[.24,-.02],[.52,-.1],[.68,-.28],[.66,-.48],[.5,-.58],[.3,-.44],[.12,-.2]],arm:[[0,.02,.07],[.4,.4,.05],[.86,.84,.03]]},
};

// l is how far the wing reaches, w how tall it is and root where it starts.
export function wings({kind,l,w,up,color,root:[x0,y0,z0],at}){
  const {outline,cover,lower,arm,fingers=[],tip}=kinds[kind],out=[],put=(id,c,body)=>out.push([id+'*',c,body]);
  // The lean is a whole number of tenths, so every corner shares one plane.
  const rise=up?.62:.12,place=(u,v,lift=0)=>{const x=Math.round(u*l*2)/2;return [x0+x,y0+v*w+u*l*rise,z0-x*.4+lift];};
  const shade=k=>'#'+[1,3,5].map(i=>Math.max(0,Math.min(255,Math.round(parseInt(color.slice(i,i+2),16)*k))).toString(16).padStart(2,'0')).join('')+color.slice(7);
  const sheet=(points,lift)=>'sheet 2 '+points.map(([u,v])=>at(place(u,v,lift))).join(' '),line=(points,lift)=>'path '+points.map(([u,v,d=.035])=>at([...place(u,v,lift),Math.max(1.4,d*w)])).join(' ');
  put('wing',color,sheet(outline));
  if(cover)put('wingCover',shade(1.18),sheet(cover,1.8));
  if(lower)put('wingLow',shade(.86),sheet(lower));
  put('wingArm',shade(kind==='bat'?.7:kind==='bug'?.6:1.18),line(arm,.6));
  fingers.forEach((f,i)=>put('wingBone'+i,shade(.7),line(f,.6)));
  if(tip)put('wingTip',shade(.55),line([[...tip[0],.07],[...tip[1],.01]],.6));
  return {strokes:out,parts:['wing','wingCover','wingLow','wingArm','wingBone0','wingBone1','wingTip'],end:place(1,.3)};
}
