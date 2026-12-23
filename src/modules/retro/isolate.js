import { fitArchitecture } from './architecture-fit.js';
import { dressArt } from './illustration.js';
import { dressForScene } from './footwear.js';
import { fitUprights } from './upright-fit.js';
import { fitLinks } from './link-fit.js';
import { singleRail } from './path-strip.js';
import { localTargets } from './targets.js';
import { resolveSet } from './layout.js';
import { fitRods } from './rod-fit.js';
import { dependencies } from './assembly.js';

// Slice a recipe before rendering. Keep the original editable for returning
// to the ensemble, and never take an action name from user-controlled text.
const names={
  coil:'Espiral',sweep:'Barrido',loft:'Secciones',oak:'Árbol de copa',patch:'Mata',rock:'Roca',crag:'Risco',shard:'Cristal',column:'Columna',cloth:'Tela',lathe:'Torno',pipe:'Tubo',extrude:'Extrusión',ring:'Aro',
  cabin:'Cabaña',apartment:'Bloque de pisos',room:'Habitación',pine:'Abeto',birch:'Abedul',palm:'Palmera',kiosk:'Quiosco',
  car:'Coche',bus:'Autobús',van:'Furgoneta',pole:'Poste',signal:'Señal',bridge:'Puente',
  lamp:'Lámpara',table:'Mesa',chair:'Silla',counter:'Mostrador',radio:'Radio',tv:'Televisor',
  tapes:'Cintas',tray:'Bandeja',burger:'Hamburguesa',cup:'Vaso',bottle:'Botella',plate:'Plato',
  fruit:'Frutero',tree:'Árbol',goal:'Portería',bench:'Banco',awning:'Toldo',arch:'Arco',
  chandelier:'Lámpara de araña',window:'Ventana',box:'Caja',cylinder:'Cilindro',cone:'Cono',sphere:'Esfera',
  roof:'Tejado',sign:'Rótulo',beam:'Barra',rail:'Ferrocarril',metro:'Metro',road:'Calzada',
  river:'Río',fence:'Valla',wall:'Pared',wire:'Cable',walk:'Acera',boards:'Barrera',strip:'Franja',
};

export function listParts(args){
  const options=[];
  const seen=new Set();
  for(const key of ['items','paths','actors']){
    if(!Array.isArray(args[key])) continue;
    args[key].slice(0,80).forEach((row,i)=>{
      if(!row)return;
      if(row.def){
        if(!seen.has('def/'+row.def))options.push({id:key+'-'+i,label:'Pieza · '+row.def});
        seen.add('def/'+row.def);
        return;
      }
      if(row.group){
        if(seen.has(row.group))return;
        seen.add(row.group);
      }
      const label=row.group||row.name||row.label||row.of||(singleRail(row)?'Carril':names[row.kind])||'Personaje';
      options.push({id:key+'-'+i,label:(i+1)+' · '+label});
    });
  }
  return options;
}

export function isolate(args,id){
  const [key,index]=id.split('-');
  if(!['items','paths','actors'].includes(key)||!args[key]?.[index])throw Error('Selecciona una pieza del plano.');
  const authoredTargets=key==='actors'&&args.actors[index].targets;
  if(key==='actors')args=resolveSet(args).plan;
  if(key==='items'&&args.snap!==false){args=structuredClone(args);fitArchitecture(args);fitUprights(args);fitLinks(args);fitRods(args);}
  const row=args[key][index];
  const {era,light,seed}=args;
  if(key==='actors'){
    const {x,y,z,repeat,scatter,step,around,yaw,...actor}=row;
    if(args.world){dressArt(actor,args.world);dressForScene(actor,args.ground);}
    const winter=['snow','ice'].includes(args.ground);
    // A platform may have generated two world-space foot targets. A
    // standalone portrait has its own floor. Keep all authored constraints
    // and hand contacts, never carry the old platform into the portrait.
    const fittedFeet=!authoredTargets&&actor.targets&&Object.keys(actor.targets).every(k=>k==='leftFoot'||k==='rightFoot');
    if((!actor.targets||fittedFeet)&&actor.attach?.some(pin=>pin.fit)&&args.snap!==false){
      const simple={...actor};
      delete simple.targets;
      delete simple.goals;
      delete simple.grips;
      delete simple.rests;
      return {command:'design_actor',args:{era,light,seed,...(args.world?{world:args.world}:{}),
        face:'custom',outfit:winter?'overcoat':'tracksuit',...simple,
        parts:dependencies(args.items??[],[actor]),shot:'full'}};
    }
    if(actor.attach||actor.targets){
      if(actor.targets)actor.targets=localTargets(args.items,{...row,era,snap:args.snap},1);
      const plan={era,light,seed,ground:'none',snap:false,
        actors:[{x:0,z:0,outfit:winter?'overcoat':'tracksuit',...actor}]};
      if(actor.attach)plan.items=dependencies(args.items??[],[actor]);
      return {command:'compose_set',args:plan};
    }
    return {command:'design_actor',args:{era,light,seed,face:'young',outfit:winter?'overcoat':'tracksuit',...actor,shot:'full'}};
  }
  const rows=row.def?[{kind:'copy',of:row.def,x:0,z:0}]:
    row.group?args.items.filter(o=>!o.def&&o.group===row.group):[row];
  const selected=rows.map(item=>{
    if(row.group)return item;
    const {repeat,step,scatter,around,...one}=item;
    return one;
  });
  if(key==='items')selected.unshift(...dependencies(args.items,selected));
  return {command:'compose_set',args:{era,light,seed,ground:'none',snap:false,[key]:selected}};
}
