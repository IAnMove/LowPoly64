import { isPainted } from '../shared/game-art.js';
// All measurements are actor-local metres. Width and depth are radii. Torso
// sections and carried accessories draw from the same measurements so changing
// the silhouette doesn't pull the cuffs or straps away from their wearer.
export const faceSkinColors=['#bb7956','#b6754d','#d39672','#ad6c4a','#a35c38','#ce8c5c'];
const tones={light:'#e6b69b',warm:'#ca8b63',olive:'#ae794b',brown:'#8b5034',deep:'#643a2b'};
export function skinColor(idx,tone,custom){
  if(!custom)return tones[tone]??faceSkinColors[idx];
  return custom.length===4?'#'+[...custom.slice(1)].map(c=>c+c).join(''):custom;
}

export const packOrigin=fit=>[0,1.416,-.226*fit.depth];
export const packSize=fit=>[.37*fit.shoulders,.472,.195];

// Shoulder span, waist, hips, leg length adjustment, limb thickness.
const frames={
  slim:[.966,.918,.995,0,.92],
  athletic:[1.12,.91,.98,.025,1.08],
  broad:[1.12,1.15,1.08,-.034,1.13],
  curvy:[.93,.84,1.14,.005,.96],
  lanky:[.93,.93,.91,.073,.86],
  compact:[1.02,1.04,1.04,-.069,1.04],
};

export const hasCustomBody=a=>!!(a.anatomy||a.attach?.some(pin=>pin.fit)||a.speaking);
export const headFactor=a=>a.headScale??(hasCustomBody(a)?1.065:1);

export function bodyFit(a) {
  const [chest,waist,hips,length,thickness]=frames[a.frame]??[1,1,1,0,1];
  const proportions=a.anatomy??{};
  const size=a.build==='stocky'?1.18:a.build==='slim'?.87:1;
  const seated=a.pose==='sit'||a.pose==='eat';
  const custom=hasCustomBody(a);
  const tailored=isPainted(a.world?.art)||custom;
  const span=tailored?(['slim','lanky','curvy'].includes(a.frame)?.844:.908):1;
  return {
    seated,low:seated?-.36:a.pose==='skate'?-.135:0,
    shoulders:size*chest*span*(proportions.shoulders??1),waist:size*waist*span*(proportions.waist??1),
    hips:size*hips*span*(proportions.hips??1),depth:(1+(size-1)*.86)*(tailored?.91:1)*(proportions.depth??1),
    thickness:thickness*span*(proportions.thickness??1)*(custom?.91:1),length:seated?0:length,
  };
}

// Elliptical sections used for both the actual mesh and the moving-grip
// clearance check. All coordinates precede lean, twist and body scaling.
export function torsoSections(fit,coat){
  const {seated,shoulders,waist,hips,depth,length}=fit;
  const section=(y,x,d,span=shoulders)=>[y,x*span,d*depth];
  return [section(coat&&!seated?.59:.84+length,.221,.158,hips),
    section(.916+length,.246,.166,hips),section(1.055,.227,.157,waist),
    section(1.24,.232,.157),section(1.35,.258,.151),section(1.427,.217,.132),section(1.477,.121,.105)];
}

// Apply the jaw only to lower facial sections, leaving the atlas landmarks,
// ears, hairline and eye-level accessories in register.
export function shapeJaw(p,jaw){
  if(!jaw || p[1]>=.109)return;
  const t=1-p[1]/.109;
  if(jaw==='round'){
    p[0]*=1+.205*Math.sin(t*2.7);
    p[1]+=.008*t;
  }else if(jaw==='square'){
    p[0]*=1+.43*t;
    p[2]+=.005*t;
  }else if(jaw==='narrow'){
    p[0]*=1-.31*t;
  }else if(jaw==='long'){
    p[0]*=1-.09*t;
    p[1]-=.013*t;
  }
}

const gestures={
  wave:[[.464,1.307,.087],[.435,1.581,.131]],
  point:[[.416,1.282,.187],[.567,1.319,.381]],
  hip:[[.472,1.181,.026],[.265,1.037,.123]],
  cheer:[[.425,1.542,.061],[.39,1.788,.126]],
  reach:[[.29,1.302,.269],[.215,1.286,.536]],
};

export function armGesture(a,side,occupied) {
  if(occupied||a.pose==='sweep'||a.pose==='skate')return;
  if(side<0 && (a.gesture==='wave'||a.gesture==='point'))return;
  if(a.world && side<0 && a.pose==='offer' && a.gesture==='reach' && a.snap!==false)
    return [[.327,1.057,.025],[.239,1.075,.227]];
  return gestures[a.gesture];
}
