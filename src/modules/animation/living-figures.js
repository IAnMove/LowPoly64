// Animated figures that keep moving while another object is selected or
// played. The editor has one player with a timeline; whoever leaves it with a
// clip that loops goes on here. A pose lives for one frame: it is applied
// before drawing and removed after, so everything else sees the rest pose.
import { PropertyBinding } from 'three';
import { splitRootTracksForPlayback } from './animation.js';

const ready=new WeakMap();

function prepare(root,clip){
  let known=ready.get(root);
  if(known?.clip===clip)return known;
  const {partClip}=splitRootTracksForPlayback(clip,root),tracks=[],nodes=new Set();
  for(const track of partClip?.tracks??[]){
    const {nodeName}=PropertyBinding.parseTrackName(track.name),node=PropertyBinding.findNode(root,nodeName);
    if(!node||node===root)continue;
    const binding=new PropertyBinding(root,track.name);
    tracks.push({binding,curve:track.createInterpolant()});nodes.add(node);
  }
  // Groups that come from the same model do not move in step.
  known={clip,tracks,nodes:[...nodes],phase:(root.id*.618%1)*clip.duration};
  ready.set(root,known);return known;
}

export function livingFigures(clips){
  let posed=[];
  const inScene=(root,top)=>{let node=root;while(node&&node!==top)node=node.parent;return node===top;};
  return {
    active(top){for(const root of clips.keys())if(inScene(root,top))return true;return false;},
    pose(time,top,still){
      for(const [root,clip] of clips){
        if(!root.visible||!inScene(root,top)||still?.(root))continue;
        const {tracks,nodes,phase}=prepare(root,clip);
        for(const node of nodes)posed.push([node,node.position.clone(),node.quaternion.clone(),node.scale.clone(),node.visible]);
        const at=clip.duration>0?(time+phase)%clip.duration:0;
        for(const {binding,curve} of tracks)binding.setValue(curve.evaluate(at),0);
      }
    },
    rest(){
      for(const [node,position,quaternion,scale,visible] of posed){node.position.copy(position);node.quaternion.copy(quaternion);node.scale.copy(scale);node.visible=visible;}
      posed=[];
    },
  };
}
