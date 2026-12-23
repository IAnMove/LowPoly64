import { assembled } from './realm-props.js';
import { realmOf } from './realms.js';
import { shadeItem } from './luminous.js';
import { Kit, random, paintPart } from './kit.js';
import { instance, partsByName, gripPoint } from './assembly.js';
import { headFactor } from './body-fit.js';
import { seatAccessory } from './seat-accessory.js';
import { enclosesHead } from './accessory-contact.js';
import { Vector3 } from 'three';
import { pathObjects } from './paths.js';
import { dressForScene } from './footwear.js';
import { makeActor, sampleBody } from './actor.js';
import { actorTargets, copyAngles } from './targets.js';
import { swingSession } from './turn-motion.js';
import { fillSurface } from './stack.js';
import { surfaceHints } from './surface-detail.js';
import { storeDetails } from './store-fit.js';
import { bankFor } from './shore-fit.js';
import { makeProp } from './props.js';
import { insideRoom } from './layout.js';
import { snowSurface } from './snow.js';
import { distantTrees } from './woodland.js';

const faces=['young','beard','freckles','moustache','gentle','smile'];
const wardrobe=['#5e3241','#31435d','#504232','#165c55','#71422b','#3a2f46'];


export function createPortrait(map,args){
  if(!args.parts)return makeActor(map,args);
  const plan={items:args.parts,world:args.world,era:args.era,seed:args.seed};
  return workshop(map,plan,random(args.seed),false,{}).dressedActor(args);
}

function workshop(map,plan,rng,winter,adjustments,swing,cast){
  const defs=partsByName(plan.items);
  const dress=surfaceHints(plan,defs);
  function part(spec,level=-1){
    if(spec.kind==='copy'){
      const parent=new Kit(spec.label??spec.of,map).build([spec.x,spec.y??0,spec.z],0,spec.scale);
      // Compose local pitch and roll before heading, then store as XYZ:
      // the native scene format saves three angles without an Euler order.
      parent.rotation.copy(copyAngles(spec));
      if(spec.mirror)parent.scale.x*=-1;
      const isPivot=level>=0&&level===swing.path.length-1;
      const parts=defs.get(spec.of);
      let mount,frame=parent;
      if(isPivot){
        swing.capture(parent);
        if(parts.some(row=>row.fixed)){
          // Both siblings share the original rest transform. Keep the
          // translation on the frame so nesting and group offsets are
          // applied once. Only the moving sibling gets clip channels.
          frame=new Kit('Conjunto · '+parent.name,map).build(parent.position.toArray());
          parent.position.set(0,0,0);
          mount=new Kit('Soporte · '+parent.name,map).build();
          mount.quaternion.copy(parent.quaternion);
          mount.scale.copy(parent.scale);
          frame.add(parent,mount);
        }
      }
      for(const row of parts){
        for(let i=0;i<(row.repeat??1);i++){
          const child=instance(row,i,rng);
          child.color??=spec.color;
          child.finish??=spec.finish;
          child.glow??=spec.glow;
          child.opacity??=spec.opacity;
          dress(child,row,spec);
          const nested=level>=0&&row===swing.path[level+1];
          const holder=mount&&row.fixed?mount:parent;
          const model=part(child,nested?level+1:-1);
          cast?.rows?.set(model,row);
          holder.add(model);
        }
      }
      return frame;
    }
    const root=makeProp(map,spec,rng,winter);
    if(spec.fill){
      const placed=fillSurface(root,spec,child=>part(child));
      (adjustments.fills??=[]).push(placed);
    }
    if(spec.mirror)root.scale.x*=-1;
    if(level>=0&&level===swing.path.length-1)swing.capture(root);
    if(spec.finish&&!assembled.has(root)){
      // Apply a generated map to the primary surface, preserving the
      // subordinate details of an existing prop (wheels, window trim, etc.).
      const pivot=root.children[0];
      const surface=pivot?.children[0];
      if(surface?.isMesh)paintPart(surface,map,spec);
    }
    shadeItem(root,spec,map);
    return root;
  }

  function dressedActor(options,report){
    const covered=plan.snap!==false&&options.attach?.some(pin=>enclosesHead(pin,defs.get(pin.of)));
    const dressed=covered?{...options,cut:'buzz',hat:'hair'}:options;
    return makeActor(map,dressed,(model,anchors,basis)=>{
      for(const pin of options.attach??[]){
        const turn=basis(pin.slot);
        const accessory=part({...pin,kind:'copy',x:0,y:0,z:0});
        const offset=new Vector3().fromArray(pin.offset??[0,0,0]);
        if(plan.snap!==false&&pin.fit===true&&!pin.offset)
          seatAccessory(accessory,pin.slot,offset,{headScale:headFactor(options)},defs.get(pin.of));
        accessory.position.fromArray(anchors[pin.slot]).add(offset.applyQuaternion(turn));
        accessory.quaternion.premultiply(turn);
        if(plan.snap!==false && pin.fit!==false && ['hand','other'].includes(pin.slot)){
          const loop=gripPoint(defs.get(pin.of));
          if(loop){
            const handle=new Vector3(...loop).multiply(accessory.scale).applyQuaternion(accessory.quaternion);
            accessory.position.fromArray(anchors[pin.slot]).sub(handle);
          }
        }
        model.add(accessory);
      }
    },report);
  }
  return {part,dressedActor,dress};
}

export function createSet(map,plan,lighting,contacts=[],adjustments={},cast) {
  const rng=random(plan.seed),pick=values=>values[Math.floor(rng()*values.length)];
  const groups=[];
  const theme=realmOf(plan.world);
  const ground=plan.ground??(theme?'paving':'concrete'),winter=ground==='snow'||ground==='ice';
  if(ground!=='none'){
    const [surface,color,span]=({
      snow:['snow','#fff8ff',460],ice:['ice','#faf2ff',320],concrete:[['concrete',2,2,{seed:plan.seed}],'#ffffff',400],
      sand:['sand','#e7b075',400],water:['water','#47a8bc',420],paving:['paving',theme?.floor??'#bcb7aa',320],
      wood:['timber',theme?.wood??'#f7dec9',150],tile:plan.world?['glazed','#d8ddd8',120]:['tiles','#ffece5',120],
      grass:plan.world?['moss',theme?.plant??'#8aa751',400]:['wool','#637447',400],
    })[ground];
    const floor=new Kit('Suelo',map);
    // UVs in metres keep the grain stable on a long shot and on a close-up.
    const r=span/(ground==='tile'?2.8:ground==='wood'?3.6:ground==='concrete'?2.5:ground==='paving'?(theme?1.9:4.5):8);
    floor.custom('Pavimento',[0,0,0],{vertices:[[-span,0,-span],[span,0,-span],[span,0,span],[-span,0,span]],
      faces:[[0,2,1],[0,3,2]],uvs:[[0,0],[r,0],[r,r],[0,r]]},color,surface);
    const group=floor.build();
    group.children[0].children[0].userData.isTerrain=true;
    group.userData.backdrop=true;
    groups.push(group);
  }
  for(const path of plan.paths??[]) {
    const children=pathObjects(map,path);
    if(cast?.rows)for(const child of children)cast.rows.set(child,path);
    groups.push(...children);
  }
  const walls=plan.paths?.filter(p=>p.kind==='wall')??[];
  if (plan.snap!==false && walls.length>=2 && ['tile','wood'].includes(ground)){
    const points=walls.flatMap(p=>p.points);
    const xs=points.map(p=>p[0]),zs=points.map(p=>p[1]);
    const height=Math.max(...walls.map(p=>p.height??3.2));
    const left=Math.min(...xs),right=Math.max(...xs),near=Math.max(...zs),far=Math.min(...zs);
    if(right-left>1 && near-far>1 && (plan.camera?.[1]??Infinity)<height){
      const top=new Kit('Techo',map);
      top.box('Yeso',[(left+right)/2,height,(far+near)/2],[right-left,.08,near-far],'#ffedcc',['stone',4,4]);
      groups.push(top.build());
    }
  }
  const rooms=plan.items?.filter(r=>r.kind==='room'&&!r.def)??[];
  const store=storeDetails(plan);
  const assemblies=new Map();
  const swing=plan.swing||plan.slide?swingSession(plan,sampleBody):null;
  const {part,dress,dressedActor}=workshop(map,plan,rng,winter,adjustments,swing,cast);
  for(const list of [plan.items,plan.actors]){
    for(const spec of list??[]){
      if(spec.def) continue;
      const count=spec.repeat??1;
      for(let i=0;i<count;i++){
        const obj=instance(spec,i,rng);
        if(list===plan.actors){
          const report=[];
          const options={face:pick(faces),outfit:winter?'overcoat':'tracksuit',
            color:pick(wardrobe),hat:winter?pick(['beanie','ushanka','scarf','hair']):'hair',
            ...(theme?{color:pick([theme.fabric,theme.wood,theme.deep,theme.roof]),accent:theme.metal,
              hat:obj.hair||obj.cut?'hair':'hood',outfit:'tunic',gear:['belt','cape']}:{}),
            // Explicit proportions use the same neutral head in groups as
            // in the portrait editor. Keep the RNG sequence for the cast.
            ...(obj.visage?{face:'custom'}:{}),
            era:plan.era,snap:plan.snap,detail:count<=3,speaking:plan.dialogue?.actors.includes(list.indexOf(spec)),...obj,...actorTargets(plan.items,{...obj,era:plan.era,snap:plan.snap})};
          if(plan.world){
            // Motion resamples exactly the same costume as the visible body.
            options.world=plan.world;
            dressForScene(options,plan.ground);
          }
          if(!obj.hat&&obj.attach?.some(pin=>pin.fit&&pin.slot==='head'))options.hat='hair';
          const actor=dressedActor(options,report);
          for(const row of report)contacts.push({actor:actor.name,...row,
            ...(row.gap>.002?{path:'/actors/'+list.indexOf(spec)+'/targets/'+row.limb}:{})});
          swing?.follow(actor,options);
          if(cast&&!cast.actor)cast.actor=actor;
          cast?.rows?.set(actor,spec);
          actor.userData.retroActorRow=list.indexOf(spec);
          groups.push(actor);
        }else {
          if((obj.kind==='lamp'||obj.kind==='counter')&&rooms.some(r=>insideRoom(r,obj)))
            obj.indoor=true;
          dress(obj,spec);
          store(obj,spec);
          const prop=part(obj,spec===swing?.path[0]?0:-1);
          const bank=bankFor(plan,spec);
          if(bank){
            const foot=makeProp(map,{...bank,x:0,z:0},random((plan.seed??37)+list.indexOf(spec)),winter);
            foot.name='Orilla';
            foot.scale.divide(prop.scale);
            prop.add(foot);
          }
          cast?.rows?.set(prop,spec);
          if(!obj.group) groups.push(prop);
          else {
            if(!assemblies.has(obj.group)){
              const parent=new Kit(obj.group,map).build([obj.x,obj.y??0,obj.z]);
              assemblies.set(obj.group,parent);
              groups.push(parent);
            }
            const parent=assemblies.get(obj.group);
            prop.position.sub(parent.position);
            parent.add(prop);
          }
          const root=obj.group?assemblies.get(obj.group):prop;
          root.userData.retroItemRow??=list.indexOf(spec);
          if(cast&&!cast.subject&&spec===cast.row)cast.subject=root;
          if(obj.kind==='lamp'&&lighting.points.length<6){
            const h=obj.size?.[1]??obj.height??(obj.radius!=null?3.2:undefined);
            if(h!=null||obj.y>1.8){
              const y=h!=null?(obj.y??0)+h*(obj.scale??1)*.86:obj.y-.21;
              lighting.points.push({at:[obj.x,y,obj.z],color:'#ffe2ae',intensity:3.7,range:5.8});
            }
          }
        }
      }
    }
  }
  if(!map?.geometryOnly && ground==='snow' && plan.camera?.[1]>8 && plan.snap!==false)
    snowSurface(groups,plan.seed,plan.era);
  if(plan.snap!==false){
    const woods=distantTrees(plan,map);
    if(woods)groups.push(woods);
  }
  if(swing)adjustments[plan.slide?'slide':'swing']=swing.bake(groups);
  return groups;
}
