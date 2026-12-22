// The characters fused in this visit, the newest first. A playable scene uses
// the first one as its protagonist and the others as its neighbours.
const list=[];
export const rememberCharacter=character=>{
  const old=list.findIndex(c=>c.name===character.name);
  if(old>=0)list.splice(old,1);
  list.unshift(character);list.length=Math.min(list.length,4);
};
export const lastCharacter=()=>list[0];
export const neighbours=()=>list.slice(1);
