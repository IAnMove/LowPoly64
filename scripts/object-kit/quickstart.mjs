// Run from the unzipped folder with node quickstart.mjs [--stdin] [output-directory].
import { resolve } from 'node:path';
import { createObjectSession } from './object-api.mjs';

const stdin = process.argv[2] === '--stdin';
const outputDir = resolve(process.argv[stdin ? 3 : 2] || './output');
const session = createObjectSession({ outputDir, summary: true, keep: true });
function request(op, body = {}) {
  const result = session.request({ version: 1, op, ...body });
  console.log(JSON.stringify(result));
  if (!result.ok && stdin) process.exitCode = 1;
  else if (!result.ok) throw Error(result.issues[0]?.suggestion);
}

if (stdin) {
  // The host chooses the output directory. Model text is only workshop data.
  process.stdin.setEncoding('utf8');
  let program = '';
  for await (const chunk of process.stdin) {
    program += chunk;
    if (program.length > 16000) break;
  }
  request('exportGLB', { design: { program }, include: ['design', 'views'] });
} else {
  request('compile', {
    design: { name: 'Atril', program: [
      'style(deco)',
      'stand=bevel(2.4,.19,1.3) | paint(shadow)',
      'case=bevel(2,2.6,.72) | on(stand)',
      'sun=sunburst() | front(case,0,.72) | spin(8s,z)',
      'grille=box(1.6,.55,.12) | front(case,0,-.8)',
    ].join('\n') },
  });
  request('edit', { edits: 'sun | move(0,.08,0)\ngrille | swap(fluting) | style(works)' });
  request('saveDesign');
  request('renderViews', { options: { width: 384, views: ['front','three-quarter'] } });
  request('exportGLB');
}
