// Dimensions measured in the box's own frame. Keep the coordinate
// contract independent of Three, for validation on both sides of MCP.
export function boxSection([width,height,depth],wall=0,opening){
  if(wall&&(Math.min(width,depth)<2*wall+.001-1e-10||height<(opening?2:1)*wall+.001-1e-10))
    return {error:'Use a thinner wall. Leave at least 1 mm of interior space on each axis.'};
  const floor=-height/2+wall;
  const ceiling=height/2-(opening?wall:0);
  if(!opening)return {floor,ceiling};
  const {side='front',width:w,height:h,sill=wall,offset=0}=opening;
  if(!['front','back','left','right'].includes(side)||![w,h,sill,offset].every(Number.isFinite)||w<.001||h<.001)
    return {error:'Opening needs a vertical side, positive width and height in metres.'};
  const normal=side==='front'||side==='back'?2:0;
  const sign=side==='front'||side==='right'?1:-1;
  const span=normal===2?width:depth;
  if(Math.abs(offset)+w/2>span/2-wall-.001+1e-10)
    return {error:'Opening width plus twice the absolute offset must fit between the side walls. Leave at least 1 mm on either side.'};
  const bottom=sill-height/2,top=bottom+h;
  if(bottom<floor-1e-10||top>ceiling-.001+1e-10)
    return {error:'Opening sill is measured from the bottom. Start at or above the floor and leave at least 1 mm below the ceiling.'};
  return {floor,ceiling,cut:{normal,sign,lo:offset-w/2,hi:offset+w/2,bottom,top}};
}

// A rectangular partition produces a closed mesh without internal faces.
// Use shared grid planes even on uncut sides so that no edge ends in the
// middle of a neighbour. Planar UVs stay aligned across all subdivisions.
function partition(size,wall,opening){
  const {floor,ceiling,cut,error}=boxSection(size,wall,opening);
  if(error)throw new Error(error);
  const half=size.map(n=>n/2);
  const grid=half.map((v,k)=>{
    const coords=[-v,v];
    if(wall)coords.push(...(k===1?[floor,ceiling]:[wall-v,v-wall]));
    if(cut&&k!==cut.normal)coords.push(...(k===1?[cut.bottom,cut.top]:[cut.lo,cut.hi]));
    return coords.sort((a,b)=>a-b).filter((v,i,all)=>!i||v-all[i-1]>1e-10);
  });
  const centers=grid.map(axis=>axis.slice(1).map((v,i)=>(v+axis[i])/2));
  function inside(cell){
    const p=cell.map((i,k)=>centers[k][i]);
    if(p.some(v=>v==null))return false;
    const [x,y,z]=p;
    if(wall&&Math.abs(x)<half[0]-wall&&Math.abs(z)<half[2]-wall&&y>floor&&y<ceiling)return false;
    if(cut){
      const {normal,sign,lo,hi,bottom,top}=cut;
      const t=p[2-normal];
      if(t>lo&&t<hi&&y>bottom&&y<top&&(!wall||sign*p[normal]>half[normal]-wall))return false;
    }
    return true;
  }
  function* cells(){
    for(const x of centers[0].keys())for(const y of centers[1].keys())for(const z of centers[2].keys()){
      const cell=[x,y,z];
      if(inside(cell))yield cell;
    }
  }
  return {grid,inside,cells};
}

// The slide preflight and rendering use precisely the same empty regions.
export function* boxCells(size,wall=0,opening){
  const {grid,cells}=partition(size,wall,opening);
  for(const cell of cells())yield [
    cell.map((i,k)=>grid[k][i]),
    cell.map((i,k)=>grid[k][i+1]),
  ];
}

export function boxShell(size,wall=0,opening){
  const {grid,inside,cells}=partition(size,wall,opening);
  const vertices=[],faces=[],uvs=[];
  function face(cell,k,sign){
    const u=(k+1)%3,v=(k+2)%3;
    const n=vertices.length;
    for(const [a,b] of [[0,0],[1,0],[1,1],[0,1]]){
      const idx=cell.slice();
      idx[k]+=Number(sign>0);idx[u]+=a;idx[v]+=b;
      const p=idx.map((i,axis)=>grid[axis][i]);
      vertices.push(p);
      const horizontal=k===0?2:0,vertical=k===1?2:1;
      uvs.push([.5+p[horizontal]/size[horizontal],.5+p[vertical]/size[vertical]]);
    }
    if(sign>0)faces.push([n,n+1,n+2],[n,n+2,n+3]);
    else faces.push([n,n+2,n+1],[n,n+3,n+2]);
  }
  for(const cell of cells()){
    for(let k=0;k<3;k++)for(const sign of [-1,1]){
      const next=cell.slice();
      next[k]+=sign;
      if(!inside(next))face(cell,k,sign);
    }
  }
  return {vertices,faces,uvs};
}
