// The people of a composed scene breathe, shift their weight and look around.
//
// Nothing of this is stored. The pose of the moment is applied just before a
// frame of the editor is drawn and taken away right after it, so selection,
// history, captures, exports and saved scenes always see the rest pose. The
// body is solved again for each key, and that keeps hands on what they hold.
import { Euler, Quaternion, Vector3 } from 'three';

const people=new WeakMap();
const beats=24,loop=7.2;

export function rememberPerson(actor,options,skull,sampleBody){ people.set(actor,{options,skull,sampleBody}); }

const wave=(u,k=1,shift=0)=>Math.sin(2*Math.PI*(k*u-shift));
// Two glances in each loop. The eyes rest longer than they travel.
const gaze=u=>{
  const step=(a,b)=>{const t=Math.max(0,Math.min(1,(u-a)/(b-a)));return t*t*(3-2*t);};
  return step(.12,.18)-step(.36,.43)-.8*(step(.58,.65)-step(.84,.92));
};

// How far each part of the actor travels from its rest pose at every key.
function bake(actor){
  const person=people.get(actor),{options,skull,sampleBody}=person;
  const rest=sampleBody(options),busy=Object.keys(options.goals??{}).some(k=>k.endsWith('Hand'))||options.pose==='read'||options.pose==='sweep';
  if(rest.parts.length>actor.children.length||rest.parts.some((p,i)=>!actor.children[i].name.startsWith(p.name)))return null;
  const calm=busy?.45:1,moves=actor.children.map(node=>({node,at:[],turn:[],long:[]})),euler=p=>new Quaternion().setFromEuler(new Euler(...(p.rotation??[])));
  const settle=(frame,position,quaternion)=>{const o={position,quaternion};frame.poseUpper(o);return o;};
  const place=(pose,p,i)=>{
    const position=new Vector3(...p.position),quaternion=euler(p);
    if(pose.legs.has(i)){position.y+=pose.frame.low;return {position,quaternion};}
    return settle(pose.frame,position,quaternion);
  };
  const start=rest.parts.map((p,i)=>place(rest,p,i)),neck=[0,1.507,.008];
  const origin=settle(rest.frame,new Vector3(...neck),new Quaternion());
  const nose=new Vector3(1,0,0),up=new Vector3(0,1,0),pins=options.attach??[],slots=new Map(pins.map((p,i)=>[actor.children[actor.children.length-pins.length+i],p.slot]));
  for(let k=0;k<beats;k++){
    const u=k/beats;
    const pose=sampleBody({...options,lean:(options.lean??0)+calm*(1.15*wave(u,2)-.3),twist:(options.twist??0)+calm*2.6*wave(u,1,.1)});
    if(pose.parts.length!==rest.parts.length||pose.contacts.some((c,i)=>c.gap>(rest.contacts[i]?.gap??0)+.004))return null;
    pose.parts.forEach((p,i)=>{
      const now=place(pose,p,i),move=moves[i],length=rest.parts[i].geometry?.params?.height;
      move.at.push(now.position.sub(start[i].position));
      move.turn.push(now.quaternion.multiply(start[i].quaternion.clone().invert()));
      move.long.push(p.geometry?.type==='cylinder'&&length>1e-8?p.geometry.params.height/length:1);
    });
    // The head and whatever is pinned to the body ride on the chest.
    const chest=settle(pose.frame,new Vector3(...neck),new Quaternion()),swing=chest.quaternion.clone().multiply(origin.quaternion.clone().invert());
    const look=new Quaternion().setFromAxisAngle(up,calm*.2*gaze(u)).multiply(new Quaternion().setFromAxisAngle(nose,calm*.035*wave(u,2,.18)));
    for(let i=rest.parts.length;i<moves.length;i++){
      const {node,at,turn,long}=moves[i],slot=slots.get(node),turned=node===skull||slot==='head'?swing.clone().multiply(look):swing;
      const travel=['hand','other'].includes(slot)?new Vector3(...pose.frame.upperPoint(pose.anchors[slot])).sub(new Vector3(...rest.frame.upperPoint(rest.anchors[slot])))
        :node.position.clone().sub(origin.position).applyQuaternion(turned).add(chest.position).sub(node.position);
      at.push(travel);turn.push(turned.clone());long.push(1);
    }
  }
  return moves.filter(m=>m.at.some(v=>v.lengthSq()>1e-10)||m.turn.some(q=>Math.abs(q.w)<1-1e-9));
}

const turn=new Quaternion(),shift=new Vector3();
export function livingPeople(){
  let crowd=[],waiting=[],posed=[];
  return {
    get size(){return crowd.length+waiting.length;},
    // People stand in the scene or inside a set that can swing.
    watch(children){
      crowd=[];waiting=[];
      for(const c of children)for(const actor of people.has(c)?[c]:c.children)if(people.has(actor)){const p=people.get(actor);(p.moves?crowd:p.moves===null?[]:waiting).push(actor);}
    },
    // One actor is solved per call, so a crowd wakes up little by little.
    prepare(){
      const actor=waiting.shift();if(!actor)return;
      const person=people.get(actor);
      try{person.moves=bake(actor);}catch(error){person.moves=null;console.warn('Living people',error);}
      person.phase=((Math.abs(actor.position.x*7.3+actor.position.z*3.1)+actor.id*.61)%1)*loop;
      if(person.moves)crowd.push(actor);
    },
    pose(time,still){
      for(const actor of crowd){
        if(still?.(actor)||!actor.visible)continue;
        const {moves,phase}=people.get(actor),f=((time+phase)%loop)/loop*beats,a=Math.floor(f)%beats,b=(a+1)%beats,t=f-Math.floor(f);
        for(const {node,at,turn:turns,long} of moves){
          posed.push({node,position:node.position.clone(),quaternion:node.quaternion.clone(),scale:node.scale.y});
          node.position.add(shift.lerpVectors(at[a],at[b],t));
          node.quaternion.premultiply(turn.slerpQuaternions(turns[a],turns[b],t));
          node.scale.y*=long[a]+(long[b]-long[a])*t;
        }
      }
    },
    rest(){
      for(const {node,position,quaternion,scale} of posed){node.position.copy(position);node.quaternion.copy(quaternion);node.scale.y=scale;}
      posed=[];
    },
  };
}
