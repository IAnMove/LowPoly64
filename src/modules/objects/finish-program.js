import { FINISHES } from './object-schema.js';

// Added only to an editable copy. A visual revision sends neither the
// local pixel maps nor redundant finish instructions to the provider.
export function workshopProgram(program,finish) {
  if (finish === '' && program) return program.replace(/^[ \t]*finish\([^()\n]*\)[ \t]*\r?\n?/gm, '');
  if (!program || !FINISHES.includes(finish)) return program;
  const command='finish('+finish+')', pattern=/^([ \t]*)finish\([^()\n]*\)/gm;
  if (pattern.test(program)) return program.replace(pattern,'$1'+command);
  return command+'\n'+program;
}
