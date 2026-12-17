// Some text models return a phrase for an atlas region despite supplying
// numeric portrait controls. Translate only recognised, positive traits.
// Explicit numbers, colours, marks and legacy region IDs take precedence.
const hints={
  eyes:[
    [/\b(heavy|hooded|narrow|entrecerrados|pesados)\b/,{lids:.79}],
    [/\b(wide|round|abiertos|redondos)\b/,{lids:1.13}],
    [/\b(almond|upswept|slanted|almendrados|rasgados)\b/,{slant:.46}],
  ],
  nose:[
    [/\b(hooked|aquiline|aguilena|ganchuda)\b/,{noseShape:'hooked'}],
    [/\b(broad|ancha)\b/,{noseShape:'broad'}],
    [/\b(upturned|snub|respingona)\b/,{noseShape:'snub'}],
    [/\b(long|prominent|larga|prominente)\b/,{bridge:.34}],
    [/\b(short|petite|small|pequena|corta)\b/,{bridge:-.33}],
    [/\b(straight|recta)\b/,{bridge:0}],
  ],
  mouth:[
    [/\b(thin|fine|finos|delgados)\b/,{lips:.81}],
    [/\b(full|plump|gruesos|carnosos)\b/,{lips:1.21}],
    [/\b(smirk|crooked smile|one corner|media sonrisa)\b/,{smirk:.64}],
  ],
};
const record=v=>v&&typeof v==='object'&&!Array.isArray(v);


const pigments={amber:'#c18834',ambar:'#c18834',green:'#47795b',verde:'#47795b',brown:'#684329',marron:'#684329',
  azul:'#467ba0',blue:'#467ba0',grey:'#858990',gray:'#858990',gris:'#858990',hazel:'#8a7539',
  red:'#ad3733',gold:'#cb9a3e',black:'#221e28',white:'#e5e9f1',violet:'#7753a8',teal:'#2c9c93'};
const headFields=new Set(['visage','features','expression','hair','hairColor','skin','skinColor','cut',
  'ears','facialHair','faceArt','teeth','noseShape','jaw']);

// Only lift a nested head when all fields are understood and no top-level
// value would get replaced. Validate every lifted value normally afterwards.
function flatten(row,path,edits){
  if(record(row.face)){
    const names=Object.keys(row.face);
    if(names.length&&names.every(k=>headFields.has(k)&&!Object.hasOwn(row,k))){
      Object.assign(row,row.face);
      row.face='custom';
      edits.push(path+'/face · separar rasgos, piel y pelo');
    }
  }
  if(!record(row.features))return;
  const f={...row.features};
  const ink=typeof f.iris==='string'?f.iris.toLowerCase():'';
  if(Object.hasOwn(pigments,ink)){
    f.iris=pigments[ink];edits.push(path+'/features/iris · '+ink+' → '+f.iris);
  }
  if(Array.isArray(f.marks)&&!f.marks.length){
    delete f.marks;edits.push(path+'/features/marks · sin marcas');
    if(!Object.keys(f).length){delete row.features;return;}
  }
  row.features=f;
}

export function portraitWords(row,path,edits,face){
  flatten(row,path,edits);
  if(row.cut==='hood'&&(row.hat===undefined||row.hat==='hood')){
    row.hat='hood';
    delete row.cut;
    edits.push(path+'/cut · capucha como tocado');
  }
  if(row.facialHair==='none'){
    row.facialHair='clean';
    edits.push(path+'/facialHair · sin barba');
  }
  if(!record(row.visage)&&row.visage!==undefined)return;
  if(!row.visage&&row.world?.art!=='ps2'&&row.faceArt!=='portrait'&&row.face!=='custom')return;
  if(row.face===undefined&&row.visage){
    row.face='custom';edits.push(path+'/face · personalizado por proporciones');
  }
  if(!record(row.features))return;
  const f={...row.features},v={...row.visage};
  for(const [key,rules] of Object.entries(hints)){
    const value=f[key];
    if(typeof value!=='string'||value.length>108||face.includes(value.trim().toLowerCase()))continue;
    const phrase=value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
    if(!/^[a-z ,. -]+$/.test(phrase)||/\b(no|not|never|sin|without|neither)\b/.test(phrase))continue;
    const keys=new Set();
    for(const [test,traits] of rules){
      if(!test.test(phrase))continue;
      for(const [field,n] of Object.entries(traits)){
        if(field==='noseShape')row.noseShape??=n;
        else v[field]??=n;
        keys.add(field);
      }
    }
    if(!keys.size)continue;
    delete f[key];
    edits.push(path+'/features/'+key+' · descripción aproximada con '+[...keys].join(', '));
  }
  if(Object.keys(v).length)row.visage=v;
  if(Object.keys(f).length||!Object.keys(row.features).length)row.features=f;
  else delete row.features;
}

// Move a misplaced block of character fields only after the user picks a
// recipient. A scene may have several equally plausible actors. Never
// replace their authored fields or consume a path, URL or unbounded prose.
export function portraitChoices(plan){
  const rows=plan.actors;
  if(!Array.isArray(rows)||!rows.length||rows.length>4||!rows.every(record))return [];
  const misplaced=Array.from(headFields).filter(key=>Object.hasOwn(plan,key));
  const notes=rows.filter(o=>Object.hasOwn(o,'faceCustom'));
  if(!misplaced.length&&!notes.length)return [];
  if(notes.some(o=>typeof o.faceCustom!=='string'||o.faceCustom.length>100||
    !/^[\p{L}\p{M}][\p{L}\p{M} ,'-]*$/u.test(o.faceCustom)))return [];
  const changes={},input={...plan};
  for(const key of misplaced){
    changes[key]=input[key];
    delete input[key];
  }
  const actors=rows.map(({faceCustom,...row})=>row);
  if(!misplaced.length)return [{input:{...input,actors},to:'Omitir notas de rostro sin traducir'}];
  const options=[];
  for(const [i,row] of actors.entries()){
    if(misplaced.some(k=>Object.hasOwn(row,k)))continue;
    const target=actors.slice();
    target[i]={...row,...changes};
    const to='Aplicar los rasgos al personaje '+(i+1)+(notes.length?' y omitir notas de rostro':'');
    options.push({input:{...input,actors:target},to});
  }
  return options;
}
