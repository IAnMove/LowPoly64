import { Matrix4, Vector3 } from 'three';

// Small z-buffer for camera selection and offline audits. Compare the
// silhouette of each group alone to the pixels it owns in the full shot.
// Both sides count and glass is solid for this conservative estimate.
// No DOM, WebGL, image data, model call or second scene graph required.
const near=.02;

function clipNear(a,b,c,draw){
  if(a[2]>=near&&b[2]>=near&&c[2]>=near){draw(a,b,c);return;}
  if(a[2]<near&&b[2]<near&&c[2]<near)return;
  const clipped=[];
  let prev=c;
  for(const p of [a,b,c]){
    if((p[2]>=near)!==(prev[2]>=near)){
      const k=(near-prev[2])/(p[2]-prev[2]);
      clipped.push([prev[0]+k*(p[0]-prev[0]),prev[1]+k*(p[1]-prev[1]),near]);
    }
    if(p[2]>=near)clipped.push(p);
    prev=p;
  }
  for(let i=2;i<clipped.length;i++)draw(clipped[0],clipped[i-1],clipped[i]);
}

export function shotMeter(groups,{position,target,fov},aspect=1,height=128,budget=18000000,masks){
  if(!Number.isInteger(height)||height<8||height>512||!Number.isFinite(aspect)||aspect<.05||aspect>8)
    throw Error('Unsupported preview size');
  const width=Math.max(1,Math.round(height*aspect));
  const size=width*height,depth=new Float32Array(size),front=new Uint32Array(size),stamp=new Uint32Array(size);
  // Optional per-pixel subject masks record the full silhouettes, even
  // behind other meshes. Normal automatic framing allocates no extra layer.
  const silhouettes=masks?new Uint8Array(size):null;
  const focal=height*.5/Math.tan(fov*Math.PI/360);
  const eye=new Vector3(...position),view=new Matrix4()
    .lookAt(eye,new Vector3(...target),new Vector3(0,1,0)).setPosition(eye).invert().elements;
  const marks=[];
  let index=0,mark,remaining=budget;
  function paint(a,b,c){
    const pa=1/a[2],pb=1/b[2],pc=1/c[2];
    const ax=width*.5+focal*a[0]*pa,ay=height*.5-focal*a[1]*pa;
    const bx=width*.5+focal*b[0]*pb,by=height*.5-focal*b[1]*pb;
    const cx=width*.5+focal*c[0]*pc,cy=height*.5-focal*c[1]*pc;
    const dx=bx-ax,dy=by-ay,ex=cx-ax,ey=cy-ay;
    const area=dx*ey-dy*ex;
    if(Math.abs(area)<1e-8)return;
    const x0=Math.max(0,Math.ceil(Math.min(ax,bx,cx)-.5)),x1=Math.min(width-1,Math.floor(Math.max(ax,bx,cx)-.5));
    const y0=Math.max(0,Math.ceil(Math.min(ay,by,cy)-.5)),y1=Math.min(height-1,Math.floor(Math.max(ay,by,cy)-.5));
    if(x0>x1||y0>y1)return;
    remaining-=(x1-x0+1)*(y1-y0+1);
    if(remaining<0)return;
    for(let y=y0;y<=y1;y++){
      const v=y+.5-ay;
      for(let x=x0;x<=x1;x++){
        const u=x+.5-ax;
        const s=(u*ey-v*ex)/area,t=(v*dx-u*dy)/area;
        if(s<0||t<0||s+t>1)continue;
        const pixel=y*width+x;
        const reciprocal=pa+s*(pb-pa)+t*(pc-pa);
        if(reciprocal<1/4000)continue;
        if(stamp[pixel]!==index){
          stamp[pixel]=index;
          mark.outline++;
          if(silhouettes)silhouettes[pixel]|=masks[index-1];
        }
        if(reciprocal>depth[pixel]){
          front[pixel]=index;
          depth[pixel]=reciprocal;
        }
      }
    }
  }
  // Coordinates are already in world space. A group can own several meshes.
  const projected=[];
  let n=0;
  for(const group of groups){
    index++;
    mark={outline:0,visible:0,screen:null,bounds:null,behind:0};
    marks.push(mark);
    let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
    for(const {positions,indices} of group.meshes){
      const count=positions.length/3,draws=indices?.length??count;
      if(draws%3||!Number.isInteger(count))throw Error('Expected triangles');
      if((n+=count+draws)>6500000)return;
      for(let i=0;i<count;i++){
        const x=positions[3*i],y=positions[3*i+1],z=positions[3*i+2];
        const p=projected[i]??(projected[i]=[0,0,0]);
        p[0]=x*view[0]+y*view[4]+z*view[8]+view[12];
        p[1]=x*view[1]+y*view[5]+z*view[9]+view[13];
        p[2]=-(x*view[2]+y*view[6]+z*view[10]+view[14]);
        if(p[2]<near){mark.behind++;continue;}
        const sx=.5+p[0]*focal/(p[2]*width),sy=.5-p[1]*focal/(p[2]*height);
        left=Math.min(left,sx);right=Math.max(right,sx);
        top=Math.min(top,sy);bottom=Math.max(bottom,sy);
      }
      for(let i=0;i<draws;i+=3){
        const a=indices?indices[i]:i,b=indices?indices[i+1]:i+1,c=indices?indices[i+2]:i+2;
        if(a>=count||b>=count||c>=count)throw Error('Invalid triangle index');
        clipNear(projected[a],projected[b],projected[c],paint);
        if(remaining<0)return;
      }
    }
    if(left<=right)mark.screen=[left,top,right,bottom];
  }
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const slot=front[y*width+x];
    if(!slot)continue;
    const row=marks[slot-1],b=row.bounds??(row.bounds=[x,y,x+1,y+1]);
    row.visible++;
    b[0]=Math.min(b[0],x);b[1]=Math.min(b[1],y);
    b[2]=Math.max(b[2],x+1);b[3]=Math.max(b[3],y+1);
  }
  for(const row of marks){
    row.coverage=row.visible/size;
    row.fraction=row.outline?row.visible/row.outline:0;
    if(row.bounds)row.bounds=row.bounds.map((v,i)=>v/(i%2?height:width));
  }
  return {marks,width,height,work:budget-remaining,...(silhouettes?{silhouettes,front}:{})};
}

export function collectSurfaces(roots,limit=260000,trace=false){
  const pos=new Vector3();
  const result=[];
  let n=0;
  for(const root of roots){
    root.updateWorldMatrix(true,true);
    const group={meshes:[]};
    root.traverseVisible(mesh=>{
      if(!mesh.isMesh||mesh.userData.isProxy||mesh.material?.opacity===0)return;
      const attr=mesh.geometry.attributes.position,indices=mesh.geometry.index?.array;
      if(!attr||(n+=Math.max(attr.count,(indices?.length??0)/3))>limit)return;
      const positions=new Float32Array(attr.count*3);
      for(let i=0;i<attr.count;i++){
        pos.fromBufferAttribute(attr,i).applyMatrix4(mesh.matrixWorld).toArray(positions,i*3);
      }
      group.meshes.push(trace?{positions,indices,mesh}:{positions,indices});
    });
    if(n>limit)return;
    result.push(group);
  }
  return result;
}
