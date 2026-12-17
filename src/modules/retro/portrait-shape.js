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
