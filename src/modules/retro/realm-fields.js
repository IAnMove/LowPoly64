// Bounds in metres, measured from the base. Compact rows and ordinary
// item objects share these sizes through primitiveSize().
export const realmBounds={
  slab:[1,.11,1],rosette:[1.6,1.6,.16],plinth:[1.12,.86,.92],steps:[3,.74,2],
  shelf:[2,2.2,.46],banner:[1.08,1.96,.14],snag:[3.8,5.1,2.6],
  flower:[.205,.464,.205],bouquet:[.417,.56,.417],
  torch:[.32,.93,.32],lantern:[.33,.58,.33],candle:[.13,.37,.13],brazier:[.92,1.32,.92],
  candelabra:[.74,1.31,.42],vial:[.155,.28,.155],tome:[.34,.09,.24],
};
export const realmKinds=Object.keys(realmBounds);
export const realmSurfaces=['ashlar','stained','runes','damask','patina','bark'];
const pick=(...values)=>({type:'string',enum:values});
export const realmFields={
  crown:{...pick('point','round','flat'),description:'Arch profile. The spring line and voussoirs follow the size. Front +Z.'},
  surround:{...pick('wall','ruin','free'),description:'Arch only. Fill the space above the curve with stonework, broken masonry or leave the arch free-standing.'},
  infill:{...pick('open','gate','glass','bars','shelves','wall'),description:'Arch only. A real opening, a timber door, stained glass, iron grate, stocked shelves or masonry recess.'},
  stock:{...pick('books','vials','candles','empty'),description:'Contents of a shelf or an arch with shelves.'},
  steps:{type:'integer',minimum:2,maximum:12,description:'Number of treads on steps. Rise towards -Z.'},
};
export function realmCost(row){
  switch(row.kind){
    case 'arch':return row.infill==='shelves'||row.stock?12:row.infill||row.size||row.crown||row.surround?7:4;
    case 'bouquet':case 'snag':case 'candelabra':case 'shelf':return 6;
    case 'steps':return Math.ceil((row.steps??5)*.5);
    case 'flower':case 'plinth':case 'brazier':case 'torch':case 'lantern':case 'rosette':return 3;
    case 'candle':case 'banner':case 'vial':case 'tome':return 2;
    default:return 0;
  }
}
