import { isPainted, isGameArt } from '../shared/game-art.js';
import { finishGameKit } from './game-kit.js';
import { heroRow } from './hero.js';
import { blockDialogue, conversationView, bakeDialogue } from './conversation.js';
import { composeView } from './compose-view.js';
import { directShot } from './shot-director.js';
import * as THREE from 'three';
import { effectiveLook, realmOf, worldDefaults } from './realms.js';
import { directWorld } from './world-colors.js';
import { installIllumination } from './luminous.js';
import { makePalette } from './kit.js';
import { createPortrait, createSet } from './set.js';
import { sharedActionShot } from './slide-camera.js';
import { slideObstructions } from './slide-space.js';
import { resolveSet } from './layout.js';

export function lighting(light) {
  const [sky,horizon,sun,ambient,intensity,fill]=({
    studio:['#212138','#7f6a70','#ffead6','#ece6ff',1.85,1.58],
    snow:['#7eafe5','#eddef1','#fff1e0','#e4ddff',1.6,1.7],
    day:['#4695d1','#f0dfc7','#ffedc5','#dce7ff',2.1,1.44],
    dusk:['#483575','#ffab7b','#ffcea0','#ffd8f1',1.9,1.52],
    night:['#121538','#6b5370','#9cbfff','#beb3e4',1.5,1.02],
    warm:['#39355b','#cf9581','#ffe5bb','#ffdacf',2.04,1.8],
  })[light];
  return {sky,horizon,sun,ambient,sun_intensity:intensity,ambient_intensity:fill,
    sun_position:[-7,10,9],bounce:.62,contact:0,points:[],guides:false,
    fog:light==='studio'?false:[23,132]};
}

// The key and the rim are fill lights, with no luminous sprite. A
// missing halo disables the sprite. A halo radius of 0 is not a valid
// point-light record and would make the project fail to reopen.
export function portraitLights(world,s=1,y=0){
  const side=world.sun==='right'?-1:1;
  return [
    {at:[-.49*side*s,(1.89+y)*s,.79*s],color:'#ffe2c8',intensity:1.04*s*s,range:2.6*s},
    {at:[.42*side*s,(1.87+y)*s,-.44*s],color:realmOf(world)?.pigments[4]??'#9ac4ff',intensity:1.81*s*s,range:1.89*s},
  ];
}

// The preview and the editor resolve the same camera, including automatic
// framing, three-coordinate aims and shared shots of moving assemblies.
export function setCamera(args,groups,cast,aspect,adjustments={}) {
  let camera;
  if(args.dialogue&&(['duo','first','second'].includes(args.framing)||!args.framing&&!args.camera))
    return conversationView(args,aspect,groups);
  if (args.camera) camera={position:args.camera.slice(0,3),target:args.camera.slice(3),fov:args.fov??48};
  else if(args.slide)camera=sharedActionShot(groups,aspect,args.fov);
  if(!camera){
    const bounds=new THREE.Box3();
    for(const g of groups) if(!g.userData.backdrop) bounds.expandByObject(g);
    const c=bounds.getCenter(new THREE.Vector3());
    const d=Math.max(.16,bounds.getSize(new THREE.Vector3()).length())*
      Math.max(1,Math.tan(55*Math.PI/360)/Math.tan((args.fov??55)*Math.PI/360));
    const actors=args.framing==='cast'&&args.actors?.some(a=>a.attach?.some(pin=>pin.fit));
    camera=actors?{position:[c.x,c.y+.118*d,c.z+d],target:c.toArray(),fov:args.fov??35}:
      {position:[c.x+.29*d,c.y+.48*d,c.z+.83*d],target:c.toArray(),fov:args.fov??55};
  }
  if(args.framing){
    const framed=composeView(args.framing,groups,camera,aspect,args.items);
    if(framed)return framed;
  }
  if(cast?.subject){
    const chosen=directShot(groups,cast.subject,cast.actor,camera,aspect,cast.rows);
    if(chosen){
      camera=chosen.camera;
      adjustments.framing={...chosen.report,camera};
    }else adjustments.framing={changed:false,tried:0};
  }
  return camera;
}

export async function buildRetro(command,args,aspect) {
  const solo=command==='design_actor',theme=realmOf(args.world);
  const {era,light:time}=effectiveLook(args,solo);
  if(args.era!==era)args={...args,era};
  if(theme)args={...args,ground:args.ground??'paving',world:worldDefaults(args.world),light:time};
  const map=await makePalette(era,args.world,args.seed);
  // Keep the extra tessellation for heroes and small sets. A crowd uses
  // the same high-detail materials on a less expensive rig.
  if(!solo&&map.detail)map.detail=(args.actors?.length??0)>3?0:1;
  const resolved=solo ? null : resolveSet(args);
  if(resolved) args=resolved.plan;
  if(args.dialogue)args=blockDialogue(args);
  if(args.slide){
    const obstructions=slideObstructions(args,{reportLiteral:true});
    if(obstructions.length)resolved.adjustments.obstructions=obstructions;
  }
  const light=lighting(time);
  const contacts=[];
  const cast=!solo&&args.hero!=null?{row:heroRow(args.items,args.hero),rows:new Map()}:null;
  const groups=solo?[createPortrait(map,args)]:createSet(map,args,light,contacts,resolved.adjustments,cast);
  if(contacts.length)resolved.adjustments.contacts=contacts;
  let camera;
  if(solo) {
    const sitting=['sit','eat'].includes(args.pose);
    const y=sitting?-.36:args.pose==='skate'?-.135:0;
    const [eye,target,distance]=({full:[1.19,.92+y*.5,3.38+y*.95],
      bust:args.pose==='offer'?[1.51,1.255,2.24]:[1.52+y,1.348+y,1.76],
      portrait:[1.62+y,1.585+y,.91]})[args.shot??'bust'];
    const s=args.scale??1;
    camera={position:[0,eye*s,distance*s],target:[0,target*s,0],fov:36};
    if(args.parts || args.anatomy || args.headScale || args.lean || args.twist || args.legScale || args.stance || args.armScale || args.ears){
      const full=args.shot==='full',portrait=args.shot==='portrait';
      const obj=full ? groups[0] : groups[0].children.find(o=>o.name==='Cabeza');
      const bounds=new THREE.Box3().setFromObject(obj,true);
      const center=bounds.getCenter(new THREE.Vector3()),span=bounds.getSize(new THREE.Vector3());
      if(!full&&!portrait)center.y-=.245*s;
      const offset=full?.225:portrait?.026:.136;
      const fit=Math.max(span.y,span.x*.92)*1.78+span.z*.26;
      const dist=full||portrait?fit:Math.max(fit,1.77*s+(args.headScale??1)*.18*s);
      camera.position=[center.x,center.y+offset*s,center.z+dist];
      camera.target=center.toArray();
    }
    // Ease the camera towards a face turned away from the torso. Do
    // not undo an intentional profile, rotate the actor or change its rig.
    if((isPainted(args.world?.art)||args.world?.art==='psx'&&(args.face==='custom'||args.visage))&&Math.abs(args.yaw??0)<40&&Math.abs(args.look??0)>=20){
      const angle=(args.yaw??0)+(args.twist??0)+args.look;
      const limit=args.shot==='full'?31:args.shot==='portrait'?16:21;
      const turn=Math.sign(angle)*Math.max(0,Math.abs(angle)-limit)*Math.PI/180;
      const depth=camera.position[2]-camera.target[2];
      camera.position[0]=camera.target[0]+Math.sin(turn)*depth;
      camera.position[2]=camera.target[2]+Math.cos(turn)*depth;
    }
    if(args.world){
      map.sky=directWorld(args.world,args.seed??37,time,camera,light,false);
      if(theme||isPainted(args.world.art)){
        light.points=portraitLights(args.world,s,y);
        light.contact=args.shot==='full'?.73:0;
      }
    }
    installIllumination(groups,light,map);
  } else {
    camera=setCamera(args,groups,cast,aspect,resolved.adjustments);
    const d=Math.hypot(...camera.target.map((v,i)=>v-camera.position[i]));
    // Keep an aerial foreground clear even for a very high camera.
    light.fog=[Math.max(10,d*.81),Math.max(88,d*2.83)];
    if (camera.position[1]-camera.target[1]>d*.31) light.sky=light.horizon;
    light.contact=.54;
    if(args.world){
      map.sky=directWorld(args.world,args.seed??37,time,camera,light,args.ground!=='none');
      const glossy=({water:.95,ice:.53,tile:.46})[args.ground];
      if(glossy)map.sky.sheen=glossy;
      else if(['concrete','paving'].includes(args.ground)&&map.sky.weather==='rain')map.sky.sheen=.58;
      else if(theme && args.ground==='paving')map.sky.sheen=.19;
      if(args.items?.some(o=>!o.def&&o.kind==='room')||
        ['tile','wood'].includes(args.ground)&&args.paths?.filter(p=>p.kind==='wall').length>=2)
        map.sky.sheltered=true;
    }
    installIllumination(groups,light,map);
  }
  if (isGameArt(map.world?.art)) finishGameKit(groups,map);
  if(args.dialogue)resolved.adjustments.dialogue=bakeDialogue(groups,args.dialogue);
  return {groups,view:{camera,lighting:light},adjustments:resolved?.adjustments};
}
