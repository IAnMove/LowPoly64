import Ajv from 'ajv';
import { Euler, Quaternion, MathUtils } from 'three';
import { car, transit } from '../../src/modules/objects/neon-district.js';
import { buildPsxStreet } from '../../src/modules/objects/psx-street.js';
import { AgentCommandError, validateToolArguments } from '../../src/modules/agent/tool-validation.js';
import { callSceneTool, validatePlacement } from './scene-profile.js';

export const psxInstructions = 'Use compose_psx once. For city streets send street with your own signs and styling. For other scenes send rows. Retrovisor builds, textures, frames and reviews the editable scene locally.';
const color = {type:'string',pattern:'^#(?:[a-fA-F0-9]{3}|[a-fA-F0-9]{6})$'};
export const psxTool = {
  name:'compose_psx', title:'Compose a textured diorama',
  description:'For urban streets use street alone. Includes 16 buildings, signs, lamps, road, cars, textures and chase camera. Otherwise send rows [kind,x,y,z,w,h,d,"#hex",yaw]. Base XYZ, Y up, camera on +Z, color and yaw optional. Kinds: box, cylinder, cone, sphere, taper, brick, tile, metal, glass, concrete, wood, facade, tower, shop, neon:HOTEL, svg:M16 1L31 30H1Z, block:CAFE (store on +Z). Special: ["road",x,0,z,w,length] or ["taxi"|"coupe"|"bus"|"lamp",x,0,z,"#hex",yaw].',
  inputSchema:{
    type:'object',additionalProperties:false,
    properties:{
      street:{type:'object',additionalProperties:false,properties:{
        style:{enum:['market','arcade','hotel','office','garage'],type:'string'},
        signs:{type:'array',minItems:1,maxItems:16,description:'Invent local signs. First two closest. Optional subtitle, e.g. 夜港|NIGHT PORT.',
          items:{type:'string',minLength:1,maxLength:33,pattern:'^[^<>|\\x00-\\x1f]{1,16}(?:\\|[^<>|\\x00-\\x1f]{1,16})?$'}},
        hero:{type:'string',enum:['coupe','taxi','bus','none']},
        paint:{...color,description:'Hero car color'},accent:color,
        traffic:{type:'string',enum:['busy','light','empty']},
        wet:{type:'boolean'},seed:{type:'integer',minimum:0,maximum:2147483647},
      }},
      rows:{type:'array',minItems:1,maxItems:40,items:{type:'array',minItems:4,maxItems:9,
        items:{anyOf:[{type:'number',minimum:-500,maximum:500},{type:'string',minLength:1,maxLength:164}]}}},
      camera:{type:'array',items:{type:'number',minimum:-500,maximum:500},minItems:6,maxItems:6,
        description:'Eye XYZ then aim XYZ. Default [0,2,10,0,3,-14].'},
      light:{type:'string',enum:['night','dusk','day']},
    },
  },
};
const valid = new Ajv().compile(psxTool.inputSchema);
const invalid = message => { throw new AgentCommandError('VALIDATION_ERROR',message); };
const colors = {box:'#ae9daa',facade:'#776580',tower:'#566282',brick:'#af6047',tile:'#778092',
  glass:'#435080',metal:'#857490',wood:'#965d3c',concrete:'#847988',neon:'#ff3266',svg:'#2b90ce',shop:'#ad6547'};
const models = new Set(['taxi','coupe','bus','lamp']);
const primitives = new Set(['box','cylinder','sphere','cone','taper']);
const box=(at,size,color,texture,material)=>({shape:'box',at,size,color,texture,material});
const lamps=color=>[
  {shape:'cylinder',at:[0,2.4,0],size:[.12,4.8,.12],color:'#30283e'},
  box([.55,4.8,0],[1.2,.09,.13],'#30283e'),
  box([1,4.67,0],[.5,.18,.35],color,undefined,'Basic'),
  box([1,4.66,.19],[1.8,1.8,.02],color,'glow'),
  box([1,.029,0],[2.5,.017,5.1],color,'glow'),
];

function placement(row,index) {
  const [tag,x,y,z,...args]=row;
  const fail=msg=>invalid('Row '+(index+1)+': '+msg);
  if (typeof tag!=='string' || ![x,y,z].every(Number.isFinite)) fail('expected kind,x,y,z.');
  const kind=tag.split(':')[0];
  if ((kind !== tag && !['neon','svg','block'].includes(kind)) || kind==='none')
    fail('unsupported row type.');
  const count=models.has(kind) ? 0 : kind==='road' ? 2 : 3;
  const dimensions=args.splice(0,count);
  if (dimensions.length!==count || !dimensions.every(n=>Number.isFinite(n) && n>=.01 && n<=100))
    fail('expected '+count+' dimensions from 0.01 to 100.');
  const color=typeof args[0]==='string' ? args.shift() : undefined;
  const yaw=args.shift() ?? 0;
  if (args.length || !Number.isFinite(yaw) || Math.abs(yaw)>360 || (color && !/^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(color)))
    fail('optional #hex color then yaw in degrees.');
  const [w,h,d]=dimensions;
  let parts;
  if (kind==='bus') parts=transit();
  else if (kind==='lamp') parts=lamps(color ?? '#ffe888');
  else if (kind==='taxi' || kind==='coupe')
    parts=car(color ?? (kind==='taxi'?'#d81c39':'#bcb5cc'),kind==='taxi',kind==='coupe','RV '+(10+index));
  else if (kind==='road') parts=[box([0,-.08,0],[w,.16,h],color ?? '#57495f','road','Basic')];
  else if (kind==='block') {
    if (w<1 || d<1 || h<4) fail('block needs width and depth >= 1, height >= 4.');
    parts=[
      box([0,(h+3.4)/2,0],[w,h-3.4,d],color ?? '#85708b','facade','Basic'),
      box([0,1.7,0],[w,3.4,d],'#675968','concrete'),
      box([0,1.23,d/2+.055],[w-.2,2.45,.105],'#966451','shop'),
      box([0,2.945,d/2+.14],[w-.12,.87,.27],index%2?'#128cbd':'#e73166','neon:'+(tag.slice(6)||'MARKET')),
    ];
  } else {
    const primitive=primitives.has(kind);
    const unlit=['facade','tower','glass'].includes(kind);
    parts=[{shape:primitive?kind:'box',at:[0,h/2,0],size:[w,h,d],color:color ?? colors[kind] ?? '#aaa0b5',
      texture:primitive?undefined:tag,material:unlit?'Basic':undefined}];
  }
  const theta=yaw*Math.PI/180, c=Math.cos(theta), s=Math.sin(theta);
  const heading=new Quaternion().setFromEuler(new Euler(0,theta,0));
  const position=([a,b,f])=>[x+a*c+f*s,y+b,z+f*c-a*s].map(n=>Number(n.toFixed(5)));
  const world = parts.map(p=>{
    // Apply the world heading after the local tilt, including wheels and rear lights.
    let rotation=p.rotation ?? [0,0,0];
    if (!p.rotation) rotation=[0,yaw,0];
    else if (yaw) {
      const local=new Quaternion().setFromEuler(new Euler(...rotation.map(MathUtils.degToRad)));
      const result=new Euler().setFromQuaternion(local.premultiply(heading));
      rotation=[result.x,result.y,result.z].map(n=>Number(MathUtils.radToDeg(n).toFixed(6)));
    }
    const part={...p,at:position(p.at),rotation};
    return Object.fromEntries(Object.entries(part).filter(([,v])=>v!=null));
  });
  const result={name:tag.slice(0,55)+' '+(index+1),parts:world};
  validatePlacement(result);
  return result;
}

export function psxPlan(input) {
  if (!valid(input)) invalid('Check layout '+valid.errors[0].instancePath+' '+valid.errors[0].message);
  if (!input.street && !input.rows) invalid('Send street or rows.');
  const light=input.light ?? 'night';
  const street=input.street && buildPsxStreet(input.street,light);
  const groups=(street?.groups ?? []).map(({name,at,parts})=>{
    const world=parts.map(part=>({
      ...Object.fromEntries(Object.entries(part).filter(([,v])=>v!=null)),
      at:part.at.map((value,i)=>Number((value+at[i]).toFixed(5))),
    }));
    const group={name,parts:world};
    validatePlacement(group);
    return group;
  });
  groups.push(...(input.rows ?? []).map(placement));
  const pieces=groups.reduce((n,g)=>n+g.parts.length,0);
  const limit=street ? 800 : 480;
  if (pieces>limit) invalid('Reduce vehicles or use at most '+limit+' parts.');
  const eye=input.camera ?? [0,2,10,0,3,-14];
  const camera=validateToolArguments('set_camera',street && !input.camera ? street.view.camera :
    {position:eye.slice(0,3),target:eye.slice(3),fov:52});
  if (street) return {groups,pieces,camera,lighting:validateToolArguments('set_lighting',street.view.lighting)};
  const looks={
    day:['#596dbc','#dbc9b0','#fef1d3',2.4],
    dusk:['#33225c','#d57765','#ffc98b',1.8],
    night:['#0d0a30','#392a50','#d1beff',1.45],
  };
  const [sky,horizon,sun,sun_intensity]=looks[light];
  const lighting=validateToolArguments('set_lighting',{
    sky,horizon,sun,sun_intensity,sun_position:[-9,15,8],ambient:'#e7dafa',ambient_intensity:1.55,
    bounce:.95,contact:.58,fog:[12,98],guides:false,
  });
  return {groups,pieces,camera,lighting};
}

export async function composePsx(call,input) {
  const {groups,pieces,camera,lighting}=psxPlan(input);
  for (const [command,args] of [['set_lighting',lighting],['set_camera',camera],...groups.map(g=>['place_parts',g])]) {
    const result=await callSceneTool(call,command,args);
    if(!result.ok) return result;
  }
  const review=await callSceneTool(call,'review_scene',{});
  return {ok:true,command:'compose_psx',data:{
    objects:groups.length,pieces,visible:review.data?.visible,issues:review.data?.issueCount,
  }};
}
