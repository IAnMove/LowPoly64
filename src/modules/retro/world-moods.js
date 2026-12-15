// Editor-only combinations. They never inject objects, camera positions or
// subject-specific prompts into a generation. Save the normal JSON fields.
function look(name,palette,horizon,weather,light,sun,haze,orbit){
  return {name,light,world:{palette,horizon,weather,sun,haze,...(orbit?{orbit}:{})}};
}
export const worldMoods={
  amber:look('Mar de nubes al ocaso','gold','clouds','fireflies','dusk','right',.3),
  faerie:look('Bosque en flor','meadow','pines','petals','day','left',.24),
  ruins:look('Torres bajo las estrellas','rose','spires','stars','warm','right',.3),
  factory:look('Ciudad de las forjas','ash','foundry','embers','dusk','left',.45),
  glow:look('Ciudad de neón y lluvia','neon','city','rain','night','hidden',.42),
  polar:look('Aurora sobre las montañas','jade','peaks','aurora','night','right',.32),
  sea:look('Costa al amanecer','coast','sea','clear','warm','left',.24),
  snow:look('Primera nevada','moon','city','snow','snow','hidden',.51),
  rings:look('Órbita sobre el océano','moon','sea','stars','night','left',.21,'rings'),
  moons:look('Ciudad de dos lunas','rose','spires','stars','dusk','right',.24,'moons'),
  eclipse:look('Eclipse de las forjas','copper','foundry','embers','dusk','left',.35,'eclipse'),
  mist:look('Cascadas entre la bruma','jade','karst','fireflies','day','right',.32),
  hills:look('Pueblo en la ladera','rose','terraces','petals','warm','left',.27),
  layers:look('Metrópolis elevada','neon','decks','rain','night','hidden',.38),
  dunes:look('Cañón de arena','copper','canyon','dust','dusk','right',.44),
};

export function applyMood(args,key){
  if(!Object.hasOwn(worldMoods,key))return;
  const preset=worldMoods[key];
  const {art,reflect}=args.world??{};
  args.world={...preset.world};
  if(art)args.world.art=art;
  if(reflect===false)args.world.reflect=false;
  args.light=preset.light;
}
