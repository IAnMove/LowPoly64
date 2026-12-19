// The studio and the crowd share the same UV landmarks. Keep a single set
// of proportions for both the painted features and the sculpt underneath.
const families=['moustache','smile','freckles','beard','gentle','young'];

export function portraitTraits(a){
  const v=a.visage??{},f=a.features??{};
  const region=k=>families.indexOf(f[k]??(a.face==='custom'?'smile':a.face??'smile'));
  const eyes=region('eyes'),nose=region('nose'),mouth=region('mouth');
  return {
    lids:v.lids??1,bridge:v.bridge??0,smirk:v.smirk??0,
    gazeX:v.gazeX??0,gazeY:v.gazeY??0,irisScale:v.irisScale??1,
    spacing:(v.spacing??1)*[1.04,1,.97,1.03,1,.99][eyes],
    size:(v.eyes??1)*[.9,1,1.04,.94,1.03,1.09][eyes],
    tilt:(v.slant??[.14,.11,.32,-.22,.25,-.05][eyes])*.205,
    arch:v.arch??[.02,.16,.41,-.09,.6,.28][eyes],
    nose:[1.14,1,.87,1.16,.94,.85][nose]*(a.noseShape==='broad'?1.15:1),
    lips:(v.lips??1)*[.81,1,.95,.94,1.16,1.06][mouth],
    width:[1.12,1.09,.99,1.07,.97,.94][mouth],
    age:v.age??[.5,.18,.09,.46,.23,.04][eyes],
    cheek:v.cheeks??[.13,.14,-.12,.52,.33,-.36][nose],
    iris:f.iris??['#755429','#51817a','#619471','#786653','#786783','#406b87'][eyes],
    beard:a.facialHair?a.facialHair==='beard':mouth===3,
    moustache:a.facialHair?a.facialHair==='moustache':mouth===0,
    stubble:a.facialHair==='stubble',goatee:a.facialHair==='goatee',freckles:eyes===2,
  };
}

// A sculpted bridge, orbital ridge, cheekbones and lip break. The side
// planes taper back from the mouth, keeping a clear profile in rim light.
export function contourFace(p,j,u,front,t){
  const x=Math.abs(u), bell=(center,spread)=>Math.exp(-((x-center)**2)*spread);
  if(j<5)p[0]*=.976+.006*j;
  if(j<2)p[1]+=j===0?.009:.004;
  if(!front)return;
  if(j===1)p[2]+=.004*bell(0,9);
  if(j===2)p[2]+=.003*t.lips*bell(0,13);
  if(j>=3&&j<=6)p[2]-=t.cheek*.009*bell(.68,14)*(j===3||j===4?1:-.42);
  if(j>=4&&j<=6)p[2]+=.005*(t.nose-1)*bell(.15,45)+t.bridge*(j===5?.01:.006)*bell(0,30);
  if(j===5)p[2]-=.006*bell(0,40);
  if(j===4)p[2]-=.002*bell(0,29);
  if(j===6||j===7)p[2]-=.0032*t.size*bell(t.spacing*.35,36);
  if(j===8)p[2]+=.0035*bell(.38,15);
}

// Insert intermediate rings through the sculpted control points. Interpolate
// UVs separately so eyes, lips and scars stay on their original landmarks.
// Only the free spans are softened. Contacts at the crown and neck remain.
export function refinePortrait(mesh, columns, steps, traits) {
  const {vertices,uvs}=mesh, stride=columns+1, last=vertices.length/stride-1;
  const points=[],tex=[],faces=[];
  for(let j=0;j<=last*steps;j++) {
    const row=Math.min(last-1,Math.floor(j/steps)), t=j/steps-row;
    for(let i=0;i<stride;i++) {
      const index=row*stride+i;
      const a=vertices[index], b=vertices[index+stride];
      const p=vertices[Math.max(0,row-1)*stride+i];
      const q=vertices[Math.min(last,row+2)*stride+i];
      const v=a.map((x,k)=>{
        const d=b[k]-x;
        const m=.38*(b[k]-p[k]),n=.38*(q[k]-x);
        return x+t*(m+t*(3*d-2*m-n+t*(m+n-2*d)));
      });
      const uv=uvs[index].map((x,k)=>x+(uvs[index+stride][k]-x)*t);
      if (i>columns*.18 && i<columns*.82) {
        // Sculpt in the same UV frame as the paint. A continuous height
        // field crosses both the old rings and the inserted ones.
        const x=uv[0]-.5, y=uv[1];
        const u=(Math.abs(x)-.223*traits.spacing)/(.105*traits.size);
        const lid=(y-.65-.22*u*traits.tilt)/(.043*traits.size*traits.lids);
        const lip=(y-.276-.119*traits.smirk*x)/(.032*traits.lips);
        const bridge=x/(.049*traits.nose), tip=(y-.472)/.05;
        const lidRadius=u*u+lid*lid;
        v[2]+=.0048*Math.exp(-1.73*lidRadius)-.00155*Math.exp(-((lidRadius-1.09)**2)*2.8)
          +.0018*Math.exp(-lip*lip-(x*x)*60)+.00182*Math.exp(-bridge*bridge-tip*tip);
      }
      const at=points.push(v)-1;
      tex.push(uv);
      if(j && i)faces.push([at-stride-1,at-stride,at],[at-stride-1,at,at-1]);
    }
  }
  const top=points.length-stride;
  for(let i=1;i<columns-1;i++)faces.push([0,i+1,i],[top,top+i,top+i+1]);
  return {vertices:points,faces,uvs:tex};
}
