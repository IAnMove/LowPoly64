/** The same plan with empty hands held out, ready to take their side of something. */
export function carrying(plan) {
  const [first, ...rest] = [plan.brazos ?? {}].flat(), arms = first && typeof first === 'object' ? first : {};
  const { lleva: _held, manos: _both, sujeta: _pose, ...free } = arms;
  return { ...plan, brazos: [{ ...free, cuantos: Math.max(2, Number(free.cuantos) || 2), carga: true }, ...rest] };
}
