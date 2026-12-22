// Reads any static or posed model as plain triangles with their colours.
import { Color, Matrix4, Vector3 } from 'three';

const largest=512;
export function texturePixels(texture){
  const source=texture.image,width=Math.min(largest,source.width),height=Math.min(largest,source.height);
  const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
  const context=canvas.getContext('2d',{willReadFrequently:true});context.drawImage(source,0,0,width,height);
  return {width,height,data:context.getImageData(0,0,width,height).data,flipY:texture.flipY};
}

export function modelTriangles(group){
  const tris=[],tint=[],uv=[],image=[],images=[],known=new Map(),p=new Vector3(),c=new Color(),matrix=new Matrix4();
  group.updateMatrixWorld(true);
  group.traverseVisible(mesh=>{
    if(!mesh.isMesh||!mesh.geometry.attributes.position)return;
    const {index,attributes:{position,color,uv:map},groups}=mesh.geometry,count=index?.count??position.count;
    const list=Array.isArray(mesh.material)?mesh.material:[mesh.material],spans=list.length>1?groups:[{start:0,count,materialIndex:0}];
    const id=i=>index?index.getX(i):i;
    for(let copy=0;copy<(mesh.isInstancedMesh?mesh.count:1);copy++){
      matrix.copy(mesh.matrixWorld);
      if(mesh.isInstancedMesh){const own=new Matrix4();mesh.getMatrixAt(copy,own);matrix.multiply(own);}
      for(const span of spans){
        const material=list[span.materialIndex]??list[0],texture=material.map;
        if(texture?.image&&!known.has(texture)){known.set(texture,images.length);images.push(texturePixels(texture));}
        for(let i=span.start;i+2<Math.min(count,span.start+span.count);i+=3){
          const sum=[0,0,0];
          for(let k=0;k<3;k++){
            const v=id(i+k);
            if(mesh.isSkinnedMesh)mesh.getVertexPosition(v,p);else p.fromBufferAttribute(position,v);
            p.applyMatrix4(matrix);tris.push(p.x,p.y,p.z);
            if(map)uv.push(map.getX(v),map.getY(v));else uv.push(0,0);
            if(color&&material.vertexColors){sum[0]+=color.getX(v)/3;sum[1]+=color.getY(v)/3;sum[2]+=color.getZ(v)/3;}
          }
          c.copy(material.color??new Color(1,1,1));
          if(color&&material.vertexColors){c.r*=sum[0];c.g*=sum[1];c.b*=sum[2];}
          c.convertLinearToSRGB();
          tint.push(c.r*255,c.g*255,c.b*255);image.push(texture&&map?known.get(texture)??-1:-1);
        }
      }
    }
  });
  if(!tris.length)throw Error('El archivo no contiene ninguna malla.');
  return {tris:Float64Array.from(tris),texels:{tint:Float32Array.from(tint),uv:Float32Array.from(uv),image:Int32Array.from(image),images}};
}
