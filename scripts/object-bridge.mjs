// JSON Lines adapter for controllers in Blender, Python or a local process.
// Writes are disabled unless the host grants a directory at startup.
import { once } from 'node:events';
import { createObjectSession } from '../object-api.js';

const limit = 1024*1024;
const invalid = (code,suggestion) => ({
  format:'retrovisor-object-result',version:1,ok:false,
  issues:[{code,severity:'error',path:'/',piece:null,measure:{value:null},suggestion}],
});

const argv = process.argv.slice(2);
if (argv.length && (argv.length !== 2 || argv[0] !== '--output-dir' || !argv[1])) {
  console.error('Usage: node object-bridge.mjs [--output-dir DIRECTORY]');
  process.exit(2);
}
const { request: handle } = createObjectSession({ outputDir: argv[1] });

async function reply(line) {
  let response;
  if (line === null) response = invalid('INPUT_LIMIT','Keep each request under 1 MiB.');
  else {
    try { response = handle(JSON.parse(line)); }
    catch (error) {
      response = error instanceof SyntaxError
        ? invalid('INVALID_JSON','Use one complete JSON object per line.')
        : invalid('COMPILE_ERROR','The request could not be processed.');
    }
  }
  if (!process.stdout.write(JSON.stringify(response)+'\n')) await once(process.stdout,'drain');
}

let buffer = '', over = false, size = 0;
process.stdin.setEncoding('utf8');
for await (const chunk of process.stdin) {
  const rows = chunk.split('\n');
  for (const [i, segment] of rows.entries()) {
    size += Buffer.byteLength(segment);
    if (size > limit) over = true;
    if (!over) buffer += segment;
    if (i === rows.length-1) break;
    if (over || buffer.trim()) await reply(over ? null : buffer);
    buffer = ''; over = false; size = 0;
  }
}
if (over || buffer.trim()) await reply(over ? null : buffer);
