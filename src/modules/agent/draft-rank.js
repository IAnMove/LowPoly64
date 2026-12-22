// Measures drafts before anyone looks at them. It never deletes a draft and
// never judges taste, only faults that a player would notice at once.
const share=(n,total)=>total?n/total:0;

function outline({pixels,side}){
  let area=0,edge=0,left=side,right=0,top=side,low=0;
  const on=(x,y)=>x>=0&&y>=0&&x<side&&y<side&&pixels[4*(y*side+x)+3]>0;
  for(let y=0;y<side;y++)for(let x=0;x<side;x++)if(on(x,y)){
    area++;left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);low=Math.max(low,y);
    for(const [i,j] of [[1,0],[-1,0],[0,1],[0,-1]])if(!on(x+i,y+j))edge++;
  }
  // 1 is a filled rectangle. Limbs, gaps and points raise it.
  const box=2*(right-left+1+low-top+1);
  return {fill:share(area,(right-left+1)*(low-top+1)),detail:area?edge/box:0};
}

export function measureDraft({plan,features=[],size,intended,images}){
  const reasons=[];let score=100;
  const fault=(points,text)=>{if(points>0){score-=points;reasons.push(text);}};
  const parts=plan.design.parts.length,loose=plan.unattached?.meshes??0;
  fault(loose?Math.min(45,12+60*share(loose,parts)):0,loose+(loose===1?' pieza suelta':' piezas sueltas'));
  const seen=plan.free?.visibility??{},hidden=seen.hidden??[];
  // Behind the body in both presentation views is as bad as buried.
  const lost=id=>{
    const row=plan.design.parts.findIndex(p=>p.name===id);
    return ['front','angle'].every(v=>{const c=images?.[v]?.coverage?.[row];return c&&share(c.visible,c.area)<.2;});
  };
  const covered=features.filter(id=>hidden.includes(id)||seen.obscuredFromFront?.includes(id)||lost(id));
  fault(18*covered.length,'rasgo clave tapado · '+covered.join(', '));
  const rest=hidden.filter(id=>!covered.includes(id)).length;
  fault(Math.min(16,40*share(rest,parts)),rest+' piezas que no se ven');
  if(intended){
    const drift=Math.max(...size.map((n,k)=>Math.abs(Math.log(Math.max(n,.1)/intended[k]))));
    fault(drift>.3?Math.min(20,drift*22):0,'medidas lejos de lo previsto');
  }
  const flat=Math.min(...size)/Math.max(...size);
  fault(flat<.12?18:0,'casi plano de perfil');
  const front=images?.front&&outline(images.front),side=images?.side&&outline(images.side);
  if(front&&side){
    const detail=Math.max(front.detail,side.detail);
    fault(detail<1.06&&Math.min(front.fill,side.fill)>.72?16:0,'silueta de bloque');
  }
  return {score:Math.max(0,Math.round(score)),reasons};
}

// Ties stay ties. A lead under five points is not a recommendation.
export function rankDrafts(drafts){
  const list=drafts.map(d=>({draft:d,...measureDraft(d)})).sort((a,b)=>b.score-a.score);
  const best=list.length>1&&list[0].score-list[1].score>=5?list[0].draft:undefined;
  return {list,best};
}
