import { Box3, Vector3 } from 'three';
import { collectSurfaces, shotMeter } from './shot-meter.js';

// One bit per requested subject, plus one bit per head. The same triangle
// can belong to a nested detail and its carrier without being drawn twice.
export function watchGeometry(groups,rows,plan,subjects){
  const paths=new Map();
  for(const name of ['items','actors','paths'])
    for(const [i,row] of (plan[name]??[]).entries())paths.set(row,'/'+name+'/'+i);
  const tags=new Map();
  function tag(node,bit){tags.set(node,(tags.get(node)??0)|bit);}
  const tracks=[];
  for(const [i,target] of subjects.entries()){
    if(!target||i>2)return;
    const matches=[];
    for(const [node,row] of rows){
      if(row!==target.rows.at(-1))continue;
      let index=target.rows.length-2;
      for(let via=node.parent;via&&index>=0;via=via.parent){
        if(!rows.has(via))continue;
        if(rows.get(via)!==target.rows[index])break;
        index--;
      }
      if(index===-1)matches.push(node);
    }
    if(matches.length!==1)return;
    const node=matches[0];
    const bit=1<<i;
    const head=target.actor&&node.children.find(child=>child.name==='Cabeza');
    tag(node,bit);
    if(head)tag(head,bit<<3);
    const box=new Box3().setFromObject(node,true);
    if(box.isEmpty())return;
    tracks.push({bit,head:head?bit<<3:0,center:box.getCenter(new Vector3()).toArray(),
      actor:!!target.actor,detail:!!target.detail,path:target.path,
      part:target.detail?paths.get(target.rows.at(-1)):undefined});
  }
  const surfaces=collectSurfaces(groups,220000,true);
  if(!surfaces)return;
  const buckets=new Map();
  let cost=0;
  for(const group of surfaces)for(const {mesh,positions,indices} of group.meshes){
    let mask=0,path,root;
    for(let node=mesh;node;node=node.parent){
      mask|=tags.get(node)??0;
      const location=paths.get(rows.get(node));
      if(location){path??=location;root=location;}
    }
    // A very transparent pane need not hide a face. Explicitly monitored
    // translucent objects still have a silhouette of their own.
    if(!mask&&mesh.material?.opacity<.38)continue;
    const key=[root,path,mask].join('|');
    if(!buckets.has(key))buckets.set(key,{path,root,mask,meshes:[]});
    buckets.get(key).meshes.push({positions,indices});
    cost+=positions.length/3+(indices?.length??positions.length/3);
  }
  const geometry=[...buckets.values()];
  return {geometry,tracks,cost,masks:geometry.map(b=>b.mask)};
}

const pct=n=>Math.round(n*100);
const unit=x=>Math.max(0,Math.min(1,x));

function fractionOutside(left,top,right,bottom,behind){
  if(behind||left>=right||top>=bottom)return 1;
  return 1-unit((unit(right)-unit(left))*(unit(bottom)-unit(top))/((right-left)*(bottom-top)));
}

function inspectSubject(pass,model,track){
  const {geometry,masks}=model;
  const {front,silhouettes,marks}=pass;
  const {bit,head}=track;
  const blocks=new Map();
  let ghost=0,pixels=0,hiddenHead=0,skull=0;
  let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity,behind=false;
  let hl=Infinity,ht=Infinity,hr=-Infinity,hb=-Infinity,headBehind=false;
  for(const [index,mark] of marks.entries()){
    if(!(masks[index]&bit))continue;
    if(mark.behind)behind=true;
    if(mark.behind&&(masks[index]&head))headBehind=true;
    if(!mark.screen)continue;
    const [l,t,r,b]=mark.screen;
    left=Math.min(left,l);top=Math.min(top,t);
    right=Math.max(right,r);bottom=Math.max(bottom,b);
    if(masks[index]&head){
      hl=Math.min(hl,l);ht=Math.min(ht,t);
      hr=Math.max(hr,r);hb=Math.max(hb,b);
    }
  }
  for(let i=0;i<front.length;i++){
    if(!(silhouettes[i]&bit))continue;
    const k=front[i]-1;
    ghost++;
    if(masks[k]&bit)pixels++;
    else blocks.set(k,(blocks.get(k)??0)+1);
    if(silhouettes[i]&head){
      skull++;
      if(!(masks[k]&head))hiddenHead++;
    }
  }
  const cut=fractionOutside(left,top,right,bottom,behind);
  const headCut=head?fractionOutside(hl,ht,hr,hb,headBehind):0;
  const size=left<right?[right-left,bottom-top]:[0,0];
  const visible=ghost?pixels/ghost:0;
  const span=track.actor?size[1]:Math.max(...size);
  const headVisible=head&&skull>=4?(skull-hiddenHead)/skull:null;
  const main=[...blocks].sort((a,b)=>b[1]-a[1])[0];
  const blocked=main&&main[1]>.08*ghost?geometry[main[0]]:null;
  const small=track.detail?.032:track.actor?.145:.11;
  const issues=[];
  if(!ghost)issues.push(cut>=.999?'outside':'subpixel');
  else{
    if(cut>.15)issues.push('crop');
    if(headCut>.14)issues.push('headCrop');
    if(visible<.85)issues.push('blocked');
    if(headVisible!=null&&headVisible<.64)issues.push('head');
    if(span<small)issues.push('tiny');
  }
  const severity=!ghost||visible<.52||cut>.43||headCut>.35||headVisible!=null&&headVisible<.42||span<small*.57;
  const frame=ghost?[left,top,right,bottom]:undefined;
  const report={path:track.path,...(track.part?{part:track.part}:{}),visible:pct(visible),
    inFrame:pct(1-cut),height:pct(size[1]),...(headVisible!=null?{head:pct(headVisible)}:{}),
    ...(head?{headInFrame:pct(1-headCut)}:{}),
    ...(blocked?.path?{blockedBy:blocked.path,...(blocked.root!==blocked.path?{via:blocked.root}:{})}:{}),issues};
  return {report,frame,ghost,pixels,visible,cut,span,headVisible,headCut,severity};
}

export function readFrame(model,camera,aspect,height=112,budget=18000000){
  const pass=shotMeter(model.geometry,camera,aspect,height,budget,model.masks);
  if(!pass)return;
  const {marks,front}=pass;
  const subjects=model.tracks.map(track=>inspectSubject(pass,model,track));
  let sky=0;
  for(const pixel of front)if(!pixel)sky++;
  const backdrop=sky/front.length;
  return {subjects,marks,backdrop,work:pass.work+model.cost+front.length*subjects.length,
    report:{sky:pct(backdrop),subjects:subjects.map(s=>s.report)}};
}
