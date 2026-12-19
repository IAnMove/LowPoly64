// Side-by-side contact sheets use the exact images from the renders.
function layout({version,groups},free) {
  const main=groups.slice(0,2);
  const two=main.flatMap(g=>g.rows);
  const common=[...new Map(two.filter(r=>!r.item.side&&!r.item.reserve).map(r=>[r.item.id,r.item])).values()];
  const latest=main.map(g=>groups.find(entry=>entry.side===g.side && entry.correction)?.rows.find(r=>r.item.reserve));
  const hasFix=latest.some(Boolean);
  const rows=free?[
    main.map(g=>g.rows.find(r=>r.item.side)),hasFix?latest:main.map(g=>g.rows.find(r=>r.item.reserve)),
  ].filter(pair=>pair.some(Boolean)):common.map(item=>main.map(g=>g.rows.find(r=>r.item.id===item.id)));
  if(!rows.length)return;
  const title=free?(rows.length===2?'Estilo libre + prueba adicional':rows[0].find(Boolean).kind==='side'?'Estilo libre':'Prueba adicional'):
    common.length===4?'Cuatro encargos, dos modelos':common.length===1?'Un encargo, dos modelos':common.length+' encargos, dos modelos';
  // All strings that may originate at a provider are assigned as textContent.
  return {version,title,free,hasFix,limit:new Intl.NumberFormat('es-ES',{useGrouping:'always'}).format(main[0].maxTokens??8192),models:main.map(({model,effort})=>({model,effort})),
    rows:rows.map(pair=>pair.map(r=>r?{id:r.item.id,title:r.item.title,ms:r.result.ms,art:r.item.art,poster:r.poster,
      kind:r.item.side?'side':r.item.reserve?'reserve':'common',ok:r.ok,assisted:Boolean(r.suggestion),edits:r.edits.length}:null))};
}

export async function makePoster(context,data,font,free=false) {
  const packet=layout(data,free);
  if(!packet)return;
  const page=await context.newPage();
  try {
    await page.setViewportSize({width:1720,height:1550});
    await page.setContent(`<!doctype html><meta charset="utf-8"><style>
    @font-face{font-family:Arcade;src:url(data:font/woff2;base64,${font})}
    *{box-sizing:border-box}
    body{margin:0;background:#10151e;color:#f5f6f7;font-family:"Segoe UI",system-ui,sans-serif}
    main{width:1720px;padding:48px 56px 33px;background:radial-gradient(ellipse at 38% -75%,#2a4158,transparent 65%)}
    header,footer,.sub,.meta{display:flex;justify-content:space-between;align-items:center}
    header{margin-bottom:20px}
    .logo{color:#8eecd6;font:23px Arcade,monospace;letter-spacing:-.06em}
    .edition{color:#a7bacd;font:600 19px/1.3 Consolas,monospace;letter-spacing:.13em}
    .sub{padding-bottom:30px}
    h1{font-size:48px;line-height:1.04;letter-spacing:-.04em;margin:0}
    .hint{color:#b7c5d5;font-size:21px}
    .grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:33px 40px}
    .pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:11px 12px}
    h2{grid-column:span 2;font-size:27px;font-weight:650;letter-spacing:-.025em;margin:0}
    h2 b{font:18px Arcade,monospace;color:#ffc183;margin-right:15px}
    .art{float:right;color:#9daec0;font:19px/1.9 Consolas,monospace}
    .card{border-radius:11px;overflow:hidden;background:#1a222f;position:relative}
    .img{aspect-ratio:1;display:grid;place-items:center;background:radial-gradient(#303e51,#192431);position:relative}
    img{width:100%;height:100%;display:block}
    .fail{font-size:24px;color:#c9d4df;padding:28px;text-align:center}
    .meta{gap:7px;padding:13px 15px;font-size:21px;line-height:1.23}
    .meta strong{color:#9eead8;max-width:75%;text-overflow:ellipsis;white-space:nowrap;overflow:hidden}
    .card:last-child strong{color:#ffca91}
    .meta span{color:#c3d1dd;font-variant-numeric:tabular-nums;font-size:18px}
    .sticker{position:absolute;left:12px;bottom:12px;border-radius:6px;padding:5px 9px;background:#111720ed;font-size:17px;font-weight:650}
    .assist{color:#ffd097}
    footer{margin-top:30px;border-top:1px solid #394454;padding-top:21px;font-size:19px;color:#a8b8c9;gap:12px}
    footer b{color:#e6edf7;font-weight:600;white-space:nowrap}
    </style><main><header><span class="logo">RETROVISOR</span><span class="edition"></span></header>
    <div class="sub"><h1></h1><div class="hint"></div></div><div class="grid"></div><footer><span></span><b></b></footer></main>`);
    await page.evaluate(async p=>{
      const $=selector=>document.querySelector(selector);
      const el=(name,value,cls)=>{const e=document.createElement(name);if(value)e.textContent=value;if(cls)e.className=cls;return e};
      const modelTitle=key=>key==='muse-glimmer-1.5'?'Muse Glimmer 1.5':key==='deepseek-v4.1-flash'?'DeepSeek V4.1 Flash':key;
      $('.edition').textContent='MODELOS 3D  /  '+p.version.toUpperCase();
      $('h1').textContent=p.title;
      $('.hint').textContent=p.free?'Fuera del marcador principal':'Mismas instrucciones · Límite de '+p.limit+' tokens de salida';
      for(const [i,pair]of p.rows.entries()) {
        const first=pair.find(Boolean);
        const row=el('section',null,'pair');
        const title=el('h2');
        title.append(el('b','0'+(i+1)),document.createTextNode(first.kind==='side'?'Encargos distintos':p.hasFix&&first.kind==='reserve'?first.title+' · Segundo intento':first.title),
          el('span',first.art==='ps2plus'?'PS2+':first.art.toUpperCase(),'art'));
        row.append(title);
        for(const [j,r] of pair.entries()){
          const card=el('div',null,'card');
          const picture=el('div',null,'img');
          if(r?.poster) {
            const img=new Image();img.src=r.poster;picture.append(img);
            if(r.assisted)picture.append(el('span','Vista asistida','sticker assist'));
            else if(r.kind==='side')picture.append(el('span',r.title,'sticker'));
          }else picture.append(el('div',r?'Sin montaje':'Sin intento','fail'));
          const meta=el('div',null,'meta');
          meta.append(el('strong',modelTitle(p.models[j].model)),el('span',r?(r.ms/1000).toFixed(1).replace('.',',')+' s':'—'));
          card.append(picture,meta);row.append(card);
        }
        $('.grid').append(row);
      }
      const modes={minimal:'mínimo',low:'bajo',medium:'medio',high:'alto',xhigh:'muy alto',max:'máximo',off:'desactivación solicitada',none:'ninguno',default:'por defecto'};
      $('footer span').textContent='Razonamiento · '+p.models.map(m=>modelTitle(m.model)+' ('+modes[m.effort]+')').join('   /   ');
      $('footer b').textContent=p.hasFix&&p.free?'Segundo intento · hasta 2.048 tokens':'Render de Retrovisor · Ajustes locales';
      await Promise.all([...document.images].map(img=>img.decode()));
      await document.fonts.ready;
    },packet);
    return await page.locator('main').screenshot({type:'jpeg',quality:94,timeout:60000});
  } finally {await page.close();}
}
