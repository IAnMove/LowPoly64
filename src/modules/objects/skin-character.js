// The last fused character. A playable scene uses it as its protagonist.
let last;
export const rememberCharacter=character=>{last=character;};
export const lastCharacter=()=>last;
