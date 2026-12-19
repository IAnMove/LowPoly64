// Private workstation only. Manual refresh protects an in-progress scene
// when a contributor edits the source while the studio is running.
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';

const root=fileURLToPath(new URL('../',import.meta.url));
const port=41782,host='127.0.0.1';
const server=await createServer({
  root, mode:'development', logLevel:'warn', clearScreen:false,
  server:{host,port,strictPort:true,hmr:false,watch:null,cors:false,
    headers:{'X-Frame-Options':'DENY','X-Content-Type-Options':'nosniff','Cache-Control':'no-store'}},
});
try {
  await server.listen();
  console.log('Retrovisor · AI · http://'+host+':'+port+'/es/?studio=ai&provider=deepseek&libre=1&trazo=paint&style=object');
} catch(error) {
  await server.close();
  throw error;
}
