// Optional, explicitly requested second pass. Only the original model and
// one failed workshop program. Keep the primary score and receipts unchanged.
import { programSource } from '../../src/modules/agent/benchmark-patch.js';
import { faults } from '../../src/modules/agent/direct-retry.js';
export { faults };
export { mergeEdits } from '../../src/modules/agent/benchmark-patch.js';
import { evaluate } from './evaluate.mjs';
import { digest, assignment } from './request.mjs';

export function correction(item,result,effort) {
  const {lines}=programSource(result);
  const first=evaluate(item,result);
  if(first.ok)throw Error('El primer programa ya se puede construir.');
  const {payload}=assignment(item,effort);
  payload.max_tokens=2048;
  payload.messages=[
    {role:'system',content:[
      'Repair your failed 3D workshop program. Return only JSON {"edits":[[oneBasedLine,"complete replacement line"]]} with 1..8 edits.',
      'Replace only faulty lines and any required supporting lines. Empty string deletes a redundant or invalid line. Keep all other lines, part IDs, look, materials, pose, animation and intent. Each nonempty line must be a complete statement.',
      'Syntax name=shape(w,h,d) | top(parent,u,v) | paint(#RRGGBB). No nesting. Parents before children. | spin(6s,y) turns a part.',
      'One primitive can have multiple | ink(#hex,width,x,y,x,y) modifiers. For rod links use named endpoints, no positioning, rotation or other transforms. A centered pair on a single parent overlaps, use u=.45 or similar. Check every warning before answering.',
    ].join('\n')},
    {role:'user',content:JSON.stringify({task:item.brief,compiler:first.problem,
      checks:faults(lines),program:lines.map((s,i)=>[i+1,s])})},
  ];
  return {payload,hash:digest(JSON.stringify(payload)),parent:digest(result.content)};
}
