import { Box3, Vector3 } from 'three';
import { rememberTextureTransform } from '../shared/textures.js';
import { setOpacity, updateMaterialType } from '../shared/materials.js';
import { bakeRetroAO } from '../viewport/vertex-colors.js';
import { assembled } from './realm-props.js';
import { paintPart, emissions } from './kit.js';
import { hex, mix, rgb } from './world-colors.js';

const lights=emissions,windows=new WeakMap();
const regular=['coil','sweep','loft','rock','oak','patch','crag','shard','column','cloth','box','beam','sphere','ring','pipe','lathe','cylinder','extrude'];
const round=['coil','sweep','loft','sphere','lathe','cylinder','pipe','ring'];

// Effects on a mesh use the existing material/UV/vertex color formats. They
// survive save, reopen and GLB without requiring a custom runtime shader.
export function shadeItem(root,spec,map){
  const mesh=root.children[0]?.children[0];
  if(!mesh?.isMesh)return;
  const {kind,glow=0,opacity}=spec;
  const material=spec.material??(kind==='shard'?'crystal':kind==='cloth'?'canvas':undefined);
  const color=spec.color??(kind==='shard'?'#63c7e4':'#b4eeff');
  if(assembled.has(root)){
    if(opacity!=null)root.traverse(m=>{if(m.isMesh)setOpacity(m,opacity);});
    if(glow>0&&!root.children.some(c=>lights.has(c.children[0]))){
      updateMaterialType(mesh,'Basic');
      lights.set(mesh,{color:spec.color??'#'+mesh.material.color.getHexString(),glow});
    }
    return;
  }
  if(kind==='window'&&map.world){
    windows.set(mesh,spec);
  }else if(regular.includes(kind)){
    if(glow>0){
      const polished=material==='glass'||!material&&round.includes(kind);
      const pigment=hex(mix(rgb(color),[255,255,255],Math.min(.25,glow*.079)));
      if(polished||!material||material==='crystal'){
        const coat=polished?'opal':material??'flat';
        paintPart(mesh,map,{...spec,color:pigment,material:coat});
      }
      updateMaterialType(mesh,'Basic');
      bakeRetroAO(mesh,{strength:material==='crystal'?.28:.12});
    }else if(map.world){
      if(material==='glass'){
        paintPart(mesh,map,{...spec,color:spec.color??'#7694a6',material:'rainGlass'});
        updateMaterialType(mesh,'Phong');
      }
      if(kind!=='beam'&&kind!=='pipe'&&kind!=='ring'&&kind!=='extrude'){
        bakeRetroAO(mesh,{strength:material==='crystal'?.32:.17});
      }
    }
  }
  // A free-built translucent glazing sheet keeps its own printed pattern.
  // Only steep, large panes show rain. Never infer intent from a part name.
  if(map.world?.weather==='rain'&&kind==='box'&&spec.size&&!spec.panel&&!spec.opening&&!spec.wall&&
    !spec.finish?.text&&!spec.finish?.art&&(!material||material==='glass')&&
    (opacity<1||material==='glass')&&Math.abs(spec.pitch??0)<15){
    const [w,h,d]=spec.size;
    if(Math.min(w,d)<=.16&&Math.max(w,d)>=1&&h>=.72){
      paintPart(mesh,map,{...spec,material:material?'rainGlass':'flat',wet:true});
    }
  }
  if(opacity!=null)setOpacity(mesh,opacity);
  if(glow>0){
    // For composite props like a sign, keep the posts, rims and lettering.
    if(!mesh.material.isMeshBasicMaterial)updateMaterialType(mesh,'Basic');
    lights.set(mesh,{color,glow});
  }
}

function windowMap(mesh,map,spec){
  const tex=map('panorama','#ffffff',1,1,{part:true,finish:spec.finish});
  mesh.material.map?.dispose();
  mesh.material.color.set('#ffffff');
  mesh.material.map=mesh.userData.texture=tex;
  mesh.userData.textureEnabled=true;
  rememberTextureTransform(mesh,tex);
  mesh.material.needsUpdate=true;
}

export function lightSources(sources,limit){
  const picked=[];
  // The hero source should not disappear behind eight tiny repeated LEDs.
  for(const s of sources.sort((a,b)=>b.power-a.power)){
    if(picked.length>=limit)break;
    if(picked.some(o=>o.at.distanceTo(s.at)<Math.max(.35,o.halo*.82)))continue;
    picked.push(s);
  }
  return picked.map(({at,color,halo,power})=>({
    at:at.toArray(),color,halo,intensity:power,range:Math.min(80,Math.max(1.3,1.9*Math.sqrt(power))),
  }));
}

export function installIllumination(groups,light,map){
  const sources=[];
  for(const root of groups){
    root.updateWorldMatrix(true,true);
    root.traverse(mesh=>{
      const pane=windows.get(mesh);
      if(pane&&map.sky)windowMap(mesh,map,pane);
      const source=lights.get(mesh);
      if(!source)return;
      const {color,glow,reach=1}=source;
      const bounds=new Box3().setFromObject(mesh,true);
      if(bounds.isEmpty())return;
      const at=bounds.getCenter(new Vector3());
      if(at.toArray().some(v=>!Number.isFinite(v)||Math.abs(v)>1000))return;
      const [x,y,z]=bounds.getSize(new Vector3()).toArray().sort((a,b)=>b-a);
      const size=Math.min(6,Math.max(.047,Math.sqrt(x*y)*.78+.22*z));
      const halo=Math.min(24,.07+size*(.84+.24*glow));
      const power=Math.min(186,(.13+5.6*size**1.45)*glow*reach);
      sources.push({color,at,halo,power});
    });
  }
  if(!sources.length)return;
  const original=light.points;
  light.points=lightSources(sources,8-Math.min(original.length,3));
  light.points.push(...original.slice(0,8-light.points.length));
}
