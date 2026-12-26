import { Vector3 } from 'three';
import { unchangedOutside } from './object-fix.js';
import { withObject } from './object-report.js';
import { drawingViews } from './drawing-views.js';

// A frontal inlay can disappear inside a convex support even when there
// are no gaps or duplicate triangles. Estimate its position from actual
// pixels in the depth buffer. Never invent parts or alter a contour.
function candidates(ctx,view) {
  const {items,scores}=view;
  const byRow=new Map();
  const fixed=new Set(),marked=new Set();
  for(const {part:p} of ctx.rows){
    if(p.radial)fixed.add(p.radial.pivot);
    if(p.marks?.length)marked.add(p.name);
    const host=p.attach?.to??p.on;
    if(!host)continue;
    if(p.attach?.surface||p.trace)marked.add(host);
    else fixed.add(host);
  }
  const limit=Math.min(.22,.2*Math.max(...ctx.report.size));
  for(const [i,{row,box,cover,front,area}] of items.entries()){
    if(!cover||cover.ratio<.65||front>.18||scores[i]===undefined||scores[i]>.25)continue;
    const {part}=row;
    if(fixed.has(part.name)||part.attach||part.on||part.radial||part.repeat)continue;
    const other=items[cover.other], parent=other.row;
    // A front surface with its own marks carries stronger evidence of
    // being intentional than an unmarked volume hidden inside another.
    const inset=marked.has(part.name)&&cover.ratio>.9&&front<.05;
    if(row.i<=parent.i||other.area<area*(inset?1.24:2.15)||part.color===parent.part.color)continue;
    if(['glass','light'].includes(parent.part.material))continue;
    const center=box.getCenter(new Vector3()),size=box.getSize(new Vector3());
    // A hoop that lies around its host shows all the way round. Pushed forward it would come off.
    if(part.shape==='ring'&&size.y<size.z*.5)continue;
    const body=other.box.getSize(new Vector3());
    if(center.z<other.box.min.z+.28*body.z || center.z>=other.box.max.z)continue;
    if(size.z>body.z*.9||cover.depth>limit||cover.depth>body.z*.68)continue;
    // Leave the rear of the detail in the parent and expose a fraction of
    // its thickness, even if the outer mesh slopes away at the edges.
    const delta=Math.min(limit,cover.depth+Math.min(size.z*.38,.055));
    if(delta<.003||box.min.z+delta>=other.box.max.z-.001)continue;
    const list=byRow.get(row)??[];
    list.push({i,delta,related:parent.part.name});
    byRow.set(row,list);
  }
  const moves=[];
  for(const [row,targets] of byRow){
    // A mirror is indivisible. A decoration authored on opposite sides
    // is never moved to expose only one of them.
    if(targets.length!==row.children.length)continue;
    const dz=Math.min(...targets.map(t=>t.delta));
    moves.push({row,targets,dz,decorated:marked.has(row.part.name)});
  }
  return moves;
}

function apply(ctx,view,moves) {
  const design=structuredClone(ctx.design),edited=new Set(),changes=[];
  design.origin??=[...ctx.baseCenter];
  for(const {row,targets,dz} of moves){
    const part=design.parts[row.i];
    const move=v=>v.map((x,k)=>k===2?+(x+dz).toFixed(7):x);
    if(part.path)part.path=part.path.map(move);
    else part.at=move(part.at??[0,0,0]);
    edited.add(part.name);
    changes.push({piece:part.name,related:targets[0].related,delta:move([0,0,0]),centimeters:+(100*dz).toFixed(2)});
  }
  const inherited=new Map(),groups=new Map();
  for(const change of changes)groups.set(change.piece,change);
  for(const part of design.parts){
    const owner=groups.get(part.attach?.to??part.on);
    if(!owner||!(part.attach?.surface||part.trace))continue;
    groups.set(part.name,owner);
    inherited.set(part.name,owner.delta);
    (owner.carry??=[]).push(part.name);
  }
  return withObject(design,'drawing',after=>{
    const islands=after.report.islands;
    if(!islands||!unchangedOutside(ctx,after,edited,inherited))return;
    const owner=[];
    islands.forEach((nodes,i)=>nodes.forEach(n=>{owner[n]=i;}));
    const broken=new Set();
    for(const group of ctx.report.islands){
      if(!group.some(i=>owner[i]!==owner[group[0]]))continue;
      // Retain every original connection between unedited pieces. Remove
      // any proposed change which would leave one of its copies isolated.
      const fixed=group.filter(i=>!groups.has(view.items[i].row.part.name));
      if(!fixed.length||fixed.some(i=>owner[i]!==owner[fixed[0]]))return;
      for(const i of group)if(owner[i]!==owner[fixed[0]]){
        const part=view.items[i].row.part.name;
        broken.add(groups.get(part)?.piece??part);
      }
    }
    const next=drawingViews(after);
    if(!next)return;
    const keep=moves.filter(({row,targets})=>!broken.has(row.part.name)&&targets.every(({i})=>
      next.scores[i]!==undefined&&next.scores[i]>=view.scores[i]+.08));
    if(keep.length!==moves.length)return {retry:keep};
    const obscured=new Set();
    for(const [i,before] of view.scores.entries()){
      const score=next.scores[i];
      if(before==null || edited.has(view.items[i].row.part.name))continue;
      if((before>.08&&(score==null || score<before*.45)) || (before>0&&score===0))
        obscured.add(view.items[i].row.part.name);
    }
    if(obscured.size){
      // Shrink the proposed translation of the offending insert only.
      // Keep other repairs and remeasure the entire result every time.
      let changed=false;
      const retry=moves.flatMap(move=>{
        if(!move.targets.some(t=>obscured.has(t.related)))return [move];
        changed=true;
        const attempts=(move.attempts??0)+1;
        return attempts>2?[]:[{...move,attempts,dz:move.dz*.7}];
      });
      if(changed)return {retry};
      return;
    }
    for(const id of ['coincident','enclosed','disconnected']){
      const count=r=>r.issues.find(i=>i.id===id)?.count??0;
      if(count(after.report)>count(ctx.report))return;
    }
    return {design,changes,report:next.report};
  });
}

export function inspectDrawing(design,allowRelief) {
  return withObject(design,'drawing',ctx=>{
    const editable=allowRelief&&ctx.report.islands&&!design.motion&&!design.modules;
    const view=drawingViews(ctx,editable);
    if(!view)return;
    const {report}=view;
    if(editable){
      let moves=candidates(ctx,view);
      for(let pass=0;pass<4&&moves.length;pass++){
        const result=apply(ctx,view,moves);
        if(result?.design)return {...result,prior:report};
        // If a raised surface cannot carry all its marks rigidly, try
        // the independent strokes on their own before giving up.
        moves=result?.retry??(moves.some(m=>m.decorated)?moves.filter(m=>!m.decorated):[]);
      }
    }
    return {report};
  });
}
