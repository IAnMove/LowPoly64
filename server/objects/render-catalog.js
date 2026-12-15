// Visual vocabulary for a controller. All thumbnails are the real catalog
// geometry at rest. The model can select by number without seeing every recipe.
import { STYLES, styleIDs } from '../../src/modules/objects/object-styles.js';
import { capabilities } from '../../src/modules/objects/object-catalog.js';
import { invalid } from '../../src/modules/objects/object-assembly.js';
import { resultHeader, failure } from '../../src/modules/objects/object-report.js';
import { checkData } from '../../src/modules/objects/template-source.js';
import { previewAngles } from '../../src/modules/objects/object-camera.js';
import { exampleForShape } from '../../src/modules/objects/catalog-shape-recipes.js';
import { letters, paintText } from '../../src/modules/objects/print-font.js';
import { png, thumbnail } from './render-views.js';

const kinds=['shapes','components','templates'];
const accents={shape:0x5aded0,component:0xffb45c,template:0xc2a4ff};
const titles={shape:'FORMAS',component:'COMPONENTES',template:'PLANTILLAS'};
const two=(n)=>String(n).padStart(2,'0');

function selection(options) {
  checkData(options);
  const fail=(field,msg,code='INVALID_OPTION')=>invalid('/options/'+field,msg,undefined,code);
  if (!options || typeof options!=='object' || Array.isArray(options)) fail('','Provide a selection of IDs.');
  for (const key of Object.keys(options))
    if (!['style','view','start',...kinds].includes(key)) fail(key,'Choose shapes, components, templates, style, start or view.');
  const {view='three-quarter',start=1,style}=options;
  if (style!==undefined && !styleIDs.includes(style))
    fail('style','Choose a palette from styles().','UNKNOWN_STYLE');
  if (style && !kinds.some((k)=>Object.hasOwn(options,k)))
    options={...options,components:STYLES[style].components};
  if (!Number.isInteger(start) || start<1 || start>99) fail('start','Use a first number from 1 to 99.');
  if (typeof view!=='string' || !Object.hasOwn(previewAngles,view)) fail('view','Unsupported view.');
  const index=capabilities({compact:true}), items=[];
  for (const plural of kinds) {
    if (!Object.hasOwn(options,plural)) continue;
    const ids=options[plural],kind=plural.slice(0,-1);
    if (!Array.isArray(ids) || new Set(ids).size!==ids.length) fail(plural,'Choose a list of distinct IDs.');
    const known=plural==='shapes' ? index.shapes : index[plural].map((c)=>c.id);
    for (const [i,id] of ids.entries()) {
      if (!known.includes(id)) fail(plural+'/'+i,'Choose an ID from capabilities().','UNKNOWN_'+kind.toUpperCase());
      const palette = style ?? (kind==='component' ? styleIDs.find((k)=>STYLES[k].components.includes(id)) : undefined);
      items.push({number:items.length+start,kind,id,...(palette?{style:palette}:{})});
    }
  }
  if (!items.length || items.length>20) fail('','Show between 1 and 20 items per sheet.');
  if (items.at(-1).number>99) fail('start','Keep all item numbers below 100.');
  return {view,items};
}

function recipe({kind,id,style}) {
  const palette=style?{style}:{};
  if (kind==='template') return {template:id,...palette};
  if (kind==='shape') return {...exampleForShape(id),...palette};
  return {name:id,parts:[{name:'sample',use:id}],...palette};
}

function sheet({items,view}) {
  const count=items.length;
  const columns=count<=3 ? count : count<=6 ? (count===4 ? 2:3) : count<=9 ? 3 : count<=16 ? 4 : 5;
  const w=176, h=156, pad=10, gap=6, top=46;
  const width=pad*2+columns*(w+gap)-gap, height=top+Math.ceil(count/columns)*(h+gap)-gap+pad;
  const rgb=new Uint8Array(3*width*height);
  const fill=(x,y,n,m,c)=>{
    for (let j=y;j<y+m;j++) for(let i=x;i<x+n;i++) {
      const o=(j*width+i)*3;
      rgb[o]=c>>16; rgb[o+1]=(c>>8)&255; rgb[o+2]=c&255;
    }
  };
  const write=(text,color,x,y,scale)=>{
    const glyphs=letters(text);
    paintText(glyphs,color,x,y,(glyphs.length*6-1)*scale,7*scale,fill);
  };
  const category=items.every((item)=>item.kind===items[0].kind) ? items[0].kind : null;
  const title=category ? titles[category] : 'CATALOGO';
  fill(0,0,width,height,0x101822);
  fill(pad,14,4,16,category ? accents[category] : 0x5aded0);
  write('RETROVISOR',0xf3f4ea,pad+12,15,2);
  if (columns>1) write(title,category ? accents[category] : 0xa2b9c9,150,15,2);
  const range=two(items[0].number)+(count===1 ? '' : '-'+two(items.at(-1).number));
  write(range,0xbdcad5,width-pad-range.length*12,15,2);
  const budget={pixels:120000000};
  for (const [index,item] of items.entries()) {
    const x=pad+index%columns*(w+gap), y=top+Math.floor(index/columns)*(h+gap);
    fill(x,y,w,h,0x243241);
    const tw=w-8,th=h-34;
    const tile=thumbnail(recipe(item),view,tw,th,'#1b2734',budget);
    if (tile.ok===false) return {...tile,operation:'renderCatalog'};
    for (let r=0;r<th;r++) rgb.set(tile.subarray(r*tw*3,(r+1)*tw*3),((y+4+r)*width+x+4)*3);
    const color=accents[item.kind];
    write(two(item.number),color,x+10,y+h-21,2);
    write(item.id,0xf5f2e8,x+43,y+h-21,2);
    item.bounds=[x,y,x+w-1,y+h-1];
  }
  return {...resultHeader,ok:true,operation:'renderCatalog',view,items,width,height,
    mimeType:'image/png',data:png(width,height,rgb)};
}

export function renderCatalog(options) {
  try {
    return sheet(selection(options));
  } catch (e) { return failure(e,options,'renderCatalog'); }
}
