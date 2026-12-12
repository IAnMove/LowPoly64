// Exhaustive geometry and cost check. Automatic defaults intentionally count
// as selectable options, even where they resolve to the same physical parts.
import assert from 'node:assert/strict';
import { planChoices } from '../src/modules/objects/design-plan.js';
import { assemblePlan } from '../src/modules/objects/plan-assembly.js';
import { compileObject } from '../src/modules/objects/object-design.js';
import { OBJECT_EXAMPLES } from '../src/modules/objects/object-examples.js';
import { DEFAULT_STYLE_BUDGET } from '../src/modules/viewport/style-budget.js';

const counts = {};
let tested = 0;
for (const base of planChoices.base.filter(name => !Object.hasOwn(OBJECT_EXAMPLES, name))) {
  let peak = 0;
  for (const front of planChoices.front) {
    for (const top of planChoices.top) {
      for (const sides of planChoices.sides) {
        for (const stand of planChoices.stand) {
          const plan = { base, front, top, sides, stand, paint:'teal', trim:'gold' };
          const { layout } = compileObject(assemblePlan(plan));
          const triangles = layout.reduce((sum, part) => sum + part.triangles, 0);
          assert.ok(triangles > 0 && triangles <= DEFAULT_STYLE_BUDGET.maxTriangles,
            JSON.stringify({ plan, triangles }));
          peak = Math.max(peak, triangles);
          tested++;
        }
      }
    }
  }
  counts[base] = peak;
}
console.log(JSON.stringify({ combinations:tested, maxTrianglesByBase:counts }));
