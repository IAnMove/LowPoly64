import { Euler, Vector3 } from 'three';
import { Kit, rad } from './kit.js';
import { innerBand } from './vessel-finish.js';
import { solidMesh, handleMeshes } from './solid-mesh.js';

const names = { coil:'Espiral', sweep:'Barrido', loft: 'Secciones', lathe: 'Torno', extrude: 'Extrusión', pipe: 'Tubo', ring: 'Aro' };

export function makeSolid(map, spec) {
  const { kind, label, material, color = '#f3e5cb', x, y = 0, z, pitch = 0, roll = 0, yaw, scale } = spec;
  const k = new Kit(label || names[kind], map);
  const tilt=[-pitch*rad,0,roll*rad];
  const cavity=innerBand(spec);
  const surface=['loft','sweep','coil'].includes(kind)&&spec.trim?[material??'flat',1,1,{part:true,underside:spec.trim,sweep:kind==='sweep'?spec.profile:undefined}]:
    cavity==null?material:[material??'flat',1,1,{part:true,cavity}];
  k.custom(names[kind], [0, 0, 0], solidMesh(spec, map.era), color, surface, tilt);
  if(spec.handle)for(const mesh of handleMeshes(spec,map.era))
    k.custom('Asa',[0,0,0],mesh,color,material,tilt);
  if(spec.spokes){
    const {radius:r=.5,arc=360,spokes,thickness=r*.1}=spec;
    const spin=new Euler(...tilt);
    const rotate=p=>new Vector3(...p).applyEuler(spin).toArray();
    const ink=spec.finish?.ink??'#979693';
    const spokeR=Math.min(r*.025,Math.max(r*.009,thickness*.132));
    const hubR=Math.max(spokeR*3,r*.077);
    k.rod('Eje',rotate([0,0,-hubR*1.6]),rotate([0,0,hubR*1.6]),hubR,ink);
    for(let i=0;i<spokes;i++){
      const a=i*arc*rad/(arc===360?spokes:spokes-1);
      const rim=rotate([r*Math.cos(a),r*Math.sin(a),0]);
      k.rod('Radio',rotate([0,0,i%2?hubR:-hubR]),rim,spokeR,ink,null,spokeR,5);
    }
  }
  return k.build([x, y, z], yaw, scale);
}
