import { consoleEra } from '../shared/game-art.js';
// Each theme supplies pigments and environmental defaults, never subjects,
// geometry placements or a camera. Explicit values in a plan take priority.
export const realms={
  gothic:{
    title:'Gótico',hint:'Pizarra azul, vino tinto, latón y velas bajo una luna carmesí.',
    light:'night',sky:{palette:'garnet',horizon:'citadel',weather:'stars',haze:.36},orbit:'blood',
    stone:'#888195',deep:'#393344',wood:'#795044',roof:'#494761',metal:'#ba915c',fabric:'#912846',
    lightColor:'#ffb458',glass:'#e4544a',jewel:'#59e2df',plant:'#536451',floor:'#706776',
    pigments:['#120f2c','#56335b','#d58073','#392441','#f6977b','#221831','#dbceff','#f4e3ff'],
  },
  wisp:{
    title:'Ánimas',hint:'Cardenillo, líquenes y luminiscencia turquesa entre la niebla.',
    light:'night',sky:{palette:'lagoon',horizon:'grove',weather:'mist',haze:.54},
    stone:'#8c9991',deep:'#2d3845',wood:'#654f45',roof:'#325557',metal:'#73b09b',fabric:'#16605c',
    lightColor:'#83ffce',glass:'#52ecc4',jewel:'#fdad54',plant:'#788c47',floor:'#5c7776',
    pigments:['#07172c','#0d515a','#9cd8b7','#244157','#79f3c7','#082732','#afe5ef','#9cfff1'],
  },
  cinder:{
    title:'Ascua',hint:'Obsidiana, hierro viejo, luz de fragua y ceniza en el aire.',
    light:'dusk',sky:{palette:'soot',horizon:'caldera',weather:'embers',haze:.42},orbit:'eclipse',
    stone:'#71645f',deep:'#322834',wood:'#683e33',roof:'#4b3241',metal:'#c67543',fabric:'#b03625',
    lightColor:'#ff9242',glass:'#ff6d28',jewel:'#ffdc73',plant:'#776242',floor:'#60514e',
    pigments:['#190f26','#7e282b','#ff944e','#4e202b','#ffb04d','#2d1627','#efc2b9','#ff9e4e'],
  },
  fable:{
    title:'Fábula',hint:'Piedra de miel, esmalte violeta y oro a la última luz del día.',
    light:'warm',sky:{palette:'iris',horizon:'spires',weather:'fireflies',haze:.29},orbit:'moons',
    stone:'#d0ac93',deep:'#44335f',wood:'#8f5a46',roof:'#4d558c',metal:'#e4ae53',fabric:'#80438c',
    lightColor:'#ffe292',glass:'#a994ff',jewel:'#63ebec',plant:'#64834d',floor:'#b49987',
    pigments:['#272659','#9864ac','#ffcb8b','#673d81','#fff0ac','#4c386c','#f3d9ff','#ffdc87'],
  },
};
export const realmNames=Object.keys(realms);
export const realmOf=world=>Object.hasOwn(realms,world?.theme)?realms[world.theme]:undefined;
// The editor and the builder must agree even when a short model reply
// gives only a theme, or gives an art direction without an era.
export function effectiveLook(args,solo){
  const art=args.world?.art;
  return {
    era:consoleEra(art)??args.era??'ps2',
    light:args.light??realmOf(args.world)?.light??(solo?'studio':args.ground==='snow'?'snow':'day'),
  };
}

export function worldDefaults(options){
  const theme=realmOf(options);
  if(options?.horizon==='vault'){
    const {orbit,...inside}={...theme?.sky,weather:'clear',...options};
    return {...inside,sun:'hidden'};
  }
  if(!theme)return options;
  return {...theme.sky,...(theme.orbit&&options.sun!=='hidden'?{orbit:theme.orbit}:{}),...options};
}

// A deliberate change of environment. Keep the artist's choice of renderer,
// reflections, and horizontal light direction. Restoration uses the original.
export function setRealm(args,key) {
  if(!Object.hasOwn(realms,key))return args;
  const theme=realms[key];
  const {art,reflect,sun}=args.world??{};
  const world={theme:key,...theme.sky};
  if(theme.orbit)world.orbit=theme.orbit;
  if(sun && sun!=='hidden')world.sun=sun;
  if(art)world.art=art;
  if(reflect!=null)world.reflect=reflect;
  return {...args,world,light:theme.light};
}
