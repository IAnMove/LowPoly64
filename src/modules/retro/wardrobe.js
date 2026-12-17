import { portraitTraits } from './portrait-shape.js';
import { bodyFields, garmentCut } from './body-fields.js';
import { bindCargo } from './cargo.js';

// These values are the same strings Flash writes. A missing field keeps
// the renderer default, including seeded variations in crowd rows.
const controls={
  collar:['Cuello del abrigo',{stand:'Alto bordado',lapels:'Solapas',scarf:'Bufanda'}],
  facialHair:['Vello facial',{clean:'Afeitado',stubble:'Sombra',moustache:'Bigote',beard:'Barba',goatee:'Perilla'}],
  faceArt:['Dibujo del rostro',{cel:'Cel · color plano',ink:'Tinta y sombra',portrait:'PS2 · Pintado',atlas:'Realista'}],
  face:['Rostro',{moustache:'Bigote',smile:'Sonrisa',freckles:'Pecas',beard:'Barba',gentle:'Sereno',young:'Juvenil'}],
  build:['Complexión',{slim:'Delgada',regular:'Media',stocky:'Corpulenta'}],
  outfit:['Prenda',{leather:'Chaqueta de cuero',tracksuit:'Chándal',overcoat:'Abrigo',knit:'Jersey',hockey:'Hockey',work:'Ropa de trabajo · auto',jacket:'Cazadora',overalls:'Peto de trabajo',coverall:'Mono con bolsillos',suit:'Traje',tunic:'Túnica'}],
  hat:['Cabeza',{hair:'Sin gorro',ushanka:'Gorro ruso',beanie:'Gorro de lana',scarf:'Pañuelo',cap:'Gorra',peaked:'Gorra de plato',flat:'Gorra plana',hood:'Capucha'}],
  shoes:['Calzado',{shoes:'Zapatos',boots:'Botas altas',rollers:'Patines de ruedas',blades:'Patines de hielo'}],
  pose:['Pose',{stand:'De pie',walk:'Andar',offer:'Ofrecer',toast:'Brindar',eat:'Comer',sit:'Sentarse',sweep:'Barrer',push:'Empujar',skate:'Patinar',carry:'Llevar',read:'Leer'}],
  prop:['En la mano',{none:'Nada',tape:'Cinta de vídeo',glass:'Copa',burger:'Hamburguesa',bag:'Bolsa',broom:'Escoba',stick:'Palo de hockey',case:'Maletín',fries:'Patata frita',lantern:'Farol',tome:'Libro',vial:'Frasco',flower:'Flor'}],
  frame:['Silueta',{regular:'Media',slim:'Estrecha',athletic:'Atlética',broad:'Ancha',curvy:'Con curvas',lanky:'Espigada',compact:'Compacta'}],
  jaw:['Mandíbula',{round:'Redonda',square:'Cuadrada',narrow:'Estrecha',long:'Alargada'}],
  skin:['Tono de piel',{light:'Claro',warm:'Cálido',olive:'Oliva',brown:'Moreno',deep:'Oscuro'}],
  expression:['Expresión',{smile:'Sonrisa leve',focused:'Concentración',tired:'Cansancio',angry:'Enfado',sad:'Tristeza',grin:'Sonrisa amplia',surprised:'Sorpresa'}],
  ears:['Orejas',{round:'Redondas',pointed:'Puntiagudas',long:'Alargadas',droop:'Caídas'}],
  noseShape:['Perfil de nariz',{broad:'Ancha',hooked:'Aguileña',snub:'Respingona'}],
  teeth:['Colmillos',{tusks:'Inferiores',fangs:'Superiores'}],
  cut:['Peinado',{buzz:'Rapado',short:'Corto',bob:'Media melena',long:'Largo',bun:'Moño',ponytail:'Coleta',curls:'Rizos',braid:'Trenza',swept:'Puntas al viento'}],
  hair:['Color de pelo',{black:'Negro',brown:'Castaño',grey:'Canoso',auburn:'Cobrizo',blond:'Rubio'}],
  gesture:['Gesto',{wave:'Saludar',point:'Señalar',hip:'Mano en la cadera',cheer:'Celebrar',reach:'Alargar el brazo'}],
  sleeves:['Mangas',{long:'Largas',short:'Cortas',rolled:'Remangadas'}],
  bottom:['Parte inferior',{trousers:'Pantalón',shorts:'Pantalón corto',skirt:'Falda'}],
};
const featureNames=new Set(['eyes','nose','mouth','iris','marks']);
for(const [key,title] of Object.entries({eyes:'Ojos',nose:'Nariz',mouth:'Boca'}))
  controls[key]=[title,controls.face[1]];
controls.face[1]={custom:'Personalizado',...controls.face[1]};
const colors={color:'Principal',accent:'Detalles',pants:'Parte inferior'};
const gearNames={glasses:'Gafas',shades:'Gafas de sol',headphones:'Auriculares',backpack:'Mochila',
  scarf:'Bufanda',apron:'Delantal',belt:'Cinturón',lanyard:'Acreditación',vest:'Chaleco',gloves:'Guantes',cape:'Capa',satchel:'Bandolera',circlet:'Diadema con gema',
  epaulets:'Hombreras bordadas',earrings:'Pendientes'};
const markNames={freckles:'Pecas',mole:'Lunar',scar:'Cicatriz',wrinkles:'Arrugas',blush:'Colorete',
  liner:'Delineado',stubble:'Barba corta',lipstick:'Pintalabios',paint:'Pintura facial'};
const limits={gear:bodyFields.gear.maxItems,marks:4};
const visageLabels={eyes:'Tamaño de ojos',spacing:'Separación de ojos',slant:'Ángulo de ojos',arch:'Arco de cejas',lids:'Apertura de ojos',
  gazeX:'Mirada izquierda / derecha',gazeY:'Mirada abajo / arriba',irisScale:'Tamaño del iris',lips:'Volumen de labios',bridge:'Puente de la nariz',smirk:'Media sonrisa',cheeks:'Pómulos',age:'Líneas de expresión'};
const sculpt=Object.keys(bodyFields.visage.properties).map(key=>'visage-'+key);
const allowed=new Set(['hem','flare',...sculpt,...Object.keys(controls),...Object.keys(colors),...featureNames,'gear','look','nod','scale','lean','twist','headScale','armScale','legScale','skinColor','hairColor','width','stride','tuck']);

const fieldGroup=name=>sculpt.includes(name)?'visage':featureNames.has(name)?'features':['width','stride','tuck'].includes(name)?'stance':null;
const key=name=>sculpt.includes(name)?name.slice(7):name;
const read=(actor,name)=>fieldGroup(name)?actor[fieldGroup(name)]?.[key(name)]:actor[name];

export function remixActor(args,index,name,value){
  if(!allowed.has(name))throw Error('Opción de personaje desconocida.');
  // Freeze detected mounts in slot coordinates before changing a pose.
  // This keeps cargo moving with its owner on later local remixes.
  if(index!==null&&args.actors?.[index]?.gear?.includes('backpack')&&
      ['scale','lean','twist','legScale','width','stride','tuck','frame','build','pose'].includes(name)){
    const fitted=bindCargo(args);
    if(fitted?.changes.some(c=>c.actor===index))args=fitted.plan;
  }
  const row=index===null?args:args.actors?.[index];
  if(!row||typeof row!=='object'||Array.isArray(row))throw Error('Elige un personaje del plano.');
  const updated={...row};
  const group=fieldGroup(name);
  const target=group?{...row[group]}:updated;
  if(name==='skin')delete updated.skinColor;
  if(name==='hair')delete updated.hairColor;
  if(value===''||(Array.isArray(value)&&!value.length))delete target[key(name)];
  else {
    target[key(name)]=value;
    if(group==='visage'&&(![undefined,'portrait'].includes(row.faceArt) ||
        ['cel','ink','wash','noir'].includes(args.world?.art)))updated.faceArt='portrait';
  }
  if(target!==updated){
    if(Object.keys(target).length)updated[group]=target;
    else delete updated[group];
  }
  if(index===null)return updated;
  const actors=args.actors.slice();
  actors[index]=updated;
  return {...args,actors};
}

export function wardrobeColor(hex) {
  if(/^#[\da-f]{3}$/i.test(hex))return '#'+[...hex.slice(1)].map(c=>c+c).join('');
  return /^#[\da-f]{6}$/i.test(hex)?hex:'#808080';
}

function choices(...keys){
  return '<div class="ai-choices">'+keys.map(key=>{
    const [label,options]=controls[key];
    const unset=featureNames.has(key)?'Del rostro base':'Automático';
    return '<label>'+label+'<select name="'+key+'"><option value="">'+unset+'</option>'+
      Object.entries(options).map(([v,s])=>'<option value="'+v+'">'+s+'</option>').join('')+
      '</select></label>';
  }).join('')+'</div>';
}

function colorControl(key,title){
  return `<div>
    <label>${title}<input type="color" name="${key}"></label>
    <label><input type="checkbox" data-auto="${key}" aria-label="Color automático · ${title}"> Auto</label>
  </div>`;
}

function checklist(name,title,labels){
  const keys=name==='gear'?bodyFields.gear.items.enum:Object.keys(labels);
  return `<details>
    <summary>${title} <span data-count="${name}"></span></summary>
    <div class="wardrobe-gear">
      ${keys.map(key=>`<label><input type="checkbox" name="${name}" value="${key}"> ${labels[key]}</label>`).join('')}
    </div>
  </details>`;
}

export function mountWardrobe(root,part,parse,write,message){
  // Only the static field definitions above are HTML. Actor names go through
  // Option, even if the user has pasted a new plan that isn't validated yet.
  root.innerHTML=`
    <summary>Personalizar personaje</summary>
    <label class="ai-part">Personaje que quieres cambiar<select name="cast"></select></label>
    <p class="wardrobe-repeat"></p>
    ${choices('face','build','outfit','hat','pose','prop')}
    <details>
      <summary>Combinar rostros</summary>
      <p>Combina los rasgos y ajusta sus proporciones en el retrato pintado.</p>
      ${choices('faceArt','eyes','nose','mouth','expression','facialHair')}
      <details class="wardrobe-portrait"><summary>Esculpir rostro · PS2</summary>
        <div class="ai-choices">${sculpt.map(name=>{
          const {minimum,maximum}=bodyFields.visage.properties[key(name)];
          return '<label>'+visageLabels[key(name)]+' <span></span><input name="'+name+'" type="range" min="'+minimum+'" max="'+maximum+'" step=".01"></label>';
        }).join('')}</div>
        <button type="button" data-clear-visage>Recuperar proporciones de la base</button>
      </details>
      <div class="wardrobe-iris">${colorControl('iris','Color del iris')}</div>
      ${checklist('marks','Detalles de la cara',markNames)}
    </details>
    <details>
      <summary>Rasgos y proporciones</summary>
      ${choices('frame','jaw','skin','cut','hair','gesture')}
      <div class="wardrobe-iris">${colorControl('skinColor','Color libre de piel')}</div>
      <div class="wardrobe-iris">${colorControl('hairColor','Color libre de pelo')}</div>
      ${choices('ears','noseShape','teeth')}
      <div class="ai-choices">
        <label>Giro de cabeza <span></span><input name="look" type="range" min="-65" max="65"></label>
        <label>Escala <span></span><input name="scale" type="range" min=".55" max="1.35" step=".01"></label>
        <label>Cabeza <span></span><input name="headScale" type="range" min=".8" max="1.7" step=".01"></label>
        <label>Giro del torso <span></span><input name="twist" type="range" min="-55" max="55"></label>
        <label>Inclinación de cabeza <span></span><input name="nod" type="range" min="-30" max="40"></label>
        <label>Inclinación <span></span><input name="lean" type="range" min="-20" max="46"></label>
        <label>Brazos <span></span><input name="armScale" type="range" min=".7" max="1.4" step=".01"></label>
        <label>Piernas <span></span><input name="legScale" type="range" min=".6" max="1.3" step=".01"></label>
        <label>Separación <span></span><input name="width" type="range" min=".19" max=".8" step=".01"></label>
        <label>Recoger pies al sentarse <span></span><input name="tuck" type="range" min="0" max=".33" step=".01"></label>
        <label>Zancada <span></span><input name="stride" type="range" min="-.76" max=".76" step=".01"></label>
      </div>
    </details>
    <details>
      <summary>Ropa y colores</summary>
      ${choices('sleeves','bottom','shoes')}
      <div class="wardrobe-cut" hidden>
        <div class="ai-choices">
          <label>Largo <span></span><input name="hem" type="range" min="0" max="1" step=".01"></label>
          <label>Vuelo <span></span><input name="flare" type="range" min="0" max="1" step=".01"></label>
        </div>
        ${choices('collar')}
      </div>
      <div class="wardrobe-colors">
        ${Object.entries(colors).map(([key,title])=>colorControl(key,title)).join('')}
      </div>
    </details>
    ${checklist('gear','Accesorios',gearNames)}`;
  const cast=root.querySelector('[name=cast]');
  const repeat=root.querySelector('.wardrobe-repeat');
  const checks=Object.fromEntries(Object.keys(limits).map(name=>[name,[...root.querySelectorAll('[name='+name+']')]]));
  const fields=[...root.querySelectorAll('.ai-choices select')];
  const ranges=[...root.querySelectorAll('input[type=range]')];
  const swatches=[...root.querySelectorAll('input[type=color]')];
  let solo;

  function rangeLabel(input){
    const isAngle=['look','nod','lean','twist'].includes(input.name);
    const unit=fieldGroup(input.name)==='stance'?' cm':' %';
    input.previousElementSibling.textContent=isAngle?input.value+'°':Math.round(input.value*100)+unit;
  }
  root.querySelector('[data-clear-visage]').onclick=()=>{
    try{
      const args=parse(),index=solo?null:cast.selectedIndex;
      const next=sculpt.reduce((updated,name)=>remixActor(updated,index,name,''),args);
      write(next);sync(next,solo);
    }catch{message.textContent='Corrige primero el JSON del plano.';}
  };
  for(const field of ranges)field.oninput=()=>rangeLabel(field);

  function sync(args,isSolo,reset=false){
    solo=isSolo;
    const rows=Array.isArray(args?.actors)?args.actors.slice(0,16):[];
    const isolated=part.value.startsWith('actors-');
    root.hidden=!solo&&(!rows.length||Boolean(part.value&&!isolated));
    if(reset){
      root.open=solo;
      for(const section of root.querySelectorAll('details'))section.open=false;
    }
    if(root.hidden)return;
    const selected=isolated?Number(part.value.slice(7)):reset?0:Math.max(cast.selectedIndex,0);
    cast.parentElement.hidden=solo;
    if(!solo){
      cast.replaceChildren(...rows.map((row,i)=>new Option((i+1)+' · '+(row?.name||'Personaje'),String(i))));
      cast.selectedIndex=Math.min(rows.length-1,selected);
    }
    const actor=(solo?args:rows[cast.selectedIndex])??{};
    repeat.hidden=!(actor.repeat>1);
    repeat.textContent=repeat.hidden?'':'Los cambios se aplican a los '+actor.repeat+' personajes de este grupo.';
    for(const field of fields){
      field.options[0].disabled=solo&&['face','outfit'].includes(field.name);
      field.value=read(actor,field.name)??'';
    }
    root.querySelector('.wardrobe-cut').hidden=!['tunic','overcoat'].includes(actor.outfit);
    root.querySelector('[name=collar]').closest('.ai-choices').hidden=actor.outfit!=='overcoat';
    const base=portraitTraits({...actor,visage:undefined});
    const defaults={...garmentCut(actor,args.world),'visage-bridge':0,'visage-smirk':0,'visage-arch':base.arch,'visage-slant':base.tilt/.205,
      'visage-gazeX':0,'visage-gazeY':0,'visage-cheeks':base.cheek,'visage-age':base.age,look:0,nod:0,lean:0,twist:0,
      width:actor.pose==='skate'?.52:.30,stride:{walk:.498,push:.36,skate:.58}[actor.pose]??0,tuck:0};
    for(const field of ranges){
      field.value=read(actor,field.name)??defaults[field.name]??1;
      rangeLabel(field);
    }
    for(const input of swatches){
      const hex=read(actor,input.name);
      input.value=wardrobeColor(hex);
      input.closest('div').querySelector('[data-auto]').checked=!hex;
    }
    for(const [name,inputs] of Object.entries(checks)){
      const values=read(actor,name);
      const used=Array.isArray(values)?values:[];
      for(const input of inputs){
        input.checked=used.includes(input.value);
        input.disabled=!input.checked&&used.length>=limits[name];
      }
      root.querySelector('[data-count='+name+']').textContent=used.length+' / '+limits[name];
    }
  }
  root.onchange=event=>{
    try {
      const field=event.target;
      const args=parse();
      if(field===cast){
        if(part.value)part.value='actors-'+cast.value;
        sync(args,solo);
        message.textContent='';
        return;
      }
      const name=field.dataset.auto||field.name;
      let value=field.value;
      if(Object.hasOwn(checks,name)){
        const other={glasses:'shades',shades:'glasses'}[value];
        value=checks[name].filter(input=>input.checked&&(!field.checked||input.value!==other)).map(input=>input.value);
      }else if(field.type==='range')value=Number(value);
      else if(field.dataset.auto)value=field.checked?'':root.querySelector('[name='+name+']').value;
      const next=remixActor(args,solo?null:cast.selectedIndex,name,value);
      write(next);
      sync(next,solo);
    }catch{message.textContent='Corrige primero el JSON del plano.';}
  };
  return sync;
}
