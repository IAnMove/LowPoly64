// Each triangle has a tint and, if its material had one, a picture with UVs.
export function texelReader({tint,uv,image,images}){
  return (t,u,v)=>{
    const c=[tint[t*3],tint[t*3+1],tint[t*3+2]],picture=images[image[t]];
    if(!picture)return c;
    const {width,height,data,flipY}=picture,at=k=>uv[t*6+k]*(1-u-v)+uv[t*6+2+k]*u+uv[t*6+4+k]*v,wrap=x=>x-Math.floor(x);
    const x=Math.min(width-1,Math.floor(wrap(at(0))*width)),y=wrap(at(1)),i=4*(Math.min(height-1,Math.floor((flipY?1-y:y)*height))*width+x);
    return c.map((k,a)=>k*data[i+a]/255);
  };
}
