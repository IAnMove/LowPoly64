// A normal rail path is the centre of a railway. A narrow, empty rail is
// the metal bar itself, e.g. for a hand-built chassis or a sliding door.
export function singleRail(path){
  return path.kind==='rail'&&!path.cars&&path.width<=.4;
}

export function checkPathSection(path){
  if(path.kind==='strip'&&path.cars)return 'Use rail or metro for carriages.';
  if(path.kind!=='strip'&&!singleRail(path)){
    if(path.height<.2)return 'Use height >= 0.2, or a strip for a thin raised path.';
    if(path.width<.1)return 'Use width >= 0.1, or a strip for a thin raised path.';
  }
}

// Sweep a rectangular cross-section along the path. Separate UVs on each
// side avoid smearing over top edges and keep the two ends closed.
export function stripGeometry(point,steps,length,width,height){
  const vertices=[],faces=[],uvs=[];
  const quad=(a,b,c,d,uv)=>{
    const i=vertices.length;
    vertices.push(a,b,c,d);uvs.push(...uv);
    faces.push([i,i+1,i+2],[i,i+2,i+3]);
  };
  const corners=t=>[point(t,-width/2),point(t,width/2),
    point(t,width/2,height),point(t,-width/2,height)];
  const endUV=[[0,0],[1,0],[1,1],[0,1]];
  let section=corners(0);
  quad(section[3],section[2],section[1],section[0],endUV);
  for(let i=1;i<=steps;i++){
    const next=corners(i/steps);
    for(let edge=0;edge<4;edge++){
      const side=(edge+1)%4;
      const span=edge%2?height:width;
      const unit=length/steps;
      quad(section[edge],section[side],next[side],next[edge],
        [[0,(i-1)*unit],[span,(i-1)*unit],[span,i*unit],[0,i*unit]]);
    }
    section=next;
  }
  quad(...section,endUV);
  return {vertices,faces,uvs};
}

// Fit only a straight, individual rail with at least two agreeing wheels.
// The wheels, the train and all other objects retain their world transforms.
export function fitRails(paths,items){
  const changes=[];
  for(const [index,path] of (paths??[]).entries()){
    if(!singleRail(path)||path.points.length!==2)continue;
    const [[x,z],[endX,endZ]]=path.points;
    const len=Math.hypot(endX-x,endZ-z);
    if(!len)continue;
    const dx=(endX-x)/len,dz=(endZ-z)/len;
    const tops=[];
    for(const row of items){
      if(row.kind!=='cylinder'||row.y==null||!row.size||row.repeat>1||row.pitch||
        Math.abs(row.roll??0)%180!==90)continue;
      const [width,thickness,depth]=row.size,s=row.scale??1;
      if(Math.abs(width-depth)>1e-5||thickness>width*.55)continue;
      const yaw=(row.yaw??0)*Math.PI/180;
      if(Math.abs(dx*Math.cos(yaw)-dz*Math.sin(yaw))>.05)continue;
      const along=(row.x-x)*dx+(row.z-z)*dz;
      const off=Math.abs((row.x-x)*dz-(row.z-z)*dx);
      if(along<0||along>len||off>Math.min(path.width,thickness*s)*.45)continue;
      tops.push({along,y:row.y-width*s/2});
    }
    if(tops.length<2)continue;
    const min=Math.min(...tops.map(v=>v.y)),max=Math.max(...tops.map(v=>v.y));
    const from=path.height??.1;
    if(min<.01||max-min>.002||Math.abs(min-from)>.12||Math.abs(min-from)<.0001||
        !tops.some(p=>Math.abs(p.along-tops[0].along)>.1))continue;
    path.height=+min.toFixed(6);
    changes.push({index,from,to:path.height,wheels:tops.length});
  }
  return changes;
}
