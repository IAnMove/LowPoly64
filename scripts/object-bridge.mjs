// JSON Lines adapter for controllers in Blender, Python or a local process.
// Input and output are UTF-8 data. There is no filesystem or network protocol.
import { once } from 'node:events';
import * as api from '../object-api.js';

const limit = 1024*1024;
const invalid = (code,suggestion) => ({
  format:'retrovisor-object-result',version:1,ok:false,
  issues:[{code,severity:'error',path:'/',piece:null,measure:{value:null},suggestion}],
});

let current;
function handle(message) {
  if (!message || typeof message !== 'object' || message.version !== 1)
    return invalid('UNSUPPORTED_FORMAT','Supply a request object with version 1.');
  const {op, design = current, options, patch} = message;
  const query = message.compact===true && (options===undefined ||
    (options && typeof options==='object' && !Array.isArray(options))) ? {...options,compact:true} : options;
  let result;
  switch (op) {
    case 'capabilities': return api.capabilities(query);
    case 'compile': result = api.compile(design); break;
    case 'inspect': return api.inspect(design,query);
    case 'repair': result = api.repair(design,options); break;
    case 'decorate': result = api.decorate(design,options); break;
    case 'revise': result = api.revise(design,patch); break;
    case 'renderCatalog': return api.renderCatalog(options);
    case 'matchReference': return api.matchReference(design,options);
    case 'renderViews': return api.renderViews(design,options);
    case 'sampleMotion': return api.sampleMotion(design,options);
    default: return invalid('UNKNOWN_OPERATION','Use capabilities, compile, inspect, repair, decorate, revise, renderCatalog, matchReference, renderViews or sampleMotion.');
  }
  if (result.ok && message.keep === true) current = result.design;
  if (result.ok && message.compact === true) {
    const {pieces,materials,design,views,layout,...small} = result;
    return small;
  }
  return result;
}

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
