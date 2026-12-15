// Serve only a built copy. No framework, proxy, uploads or credential configuration.
// This script also works next to a downloaded dist/ with only Node installed.
import { createServer } from 'node:http';
import { createReadStream, existsSync, readdirSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root=fileURLToPath(new URL('../dist/',import.meta.url));
const host='127.0.0.1';
const port=Number(process.argv[2] ?? 5194);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error('Uso: node scripts/preview-deepseek.mjs [puerto 1-65535]');
  process.exit(1);
}
const home='/es/?studio=ai&provider=deepseek';
const types={
  '.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.json':'application/json',
  '.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.svg':'image/svg+xml','.ico':'image/x-icon',
  '.woff2':'font/woff2','.glb':'model/gltf-binary','.mp4':'video/mp4','.webm':'video/webm','.wav':'audio/wav',
  '.wasm':'application/wasm','.zip':'application/zip','.md':'text/plain; charset=utf-8','.txt':'text/plain; charset=utf-8',
};
const files=new Map();
function list(dir,prefix) {
  for (const entry of readdirSync(dir,{withFileTypes:true})) {
    if (entry.name.startsWith('.')) continue;
    const url=prefix+entry.name, path=join(dir,entry.name);
    if (entry.isDirectory()) list(path,url+'/');
    else if (entry.isFile() && Object.hasOwn(types,extname(path))) files.set(url,path);
  }
}
if (!existsSync(join(root,'es','index.html'))) {
  console.error('Falta dist/es/index.html. Ejecuta npm run build primero.');
  process.exit(1);
}
list(root,'/');

const server=createServer((req,res)=>{
  res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Frame-Options','DENY');
  res.setHeader('Content-Security-Policy',[
    "frame-ancestors 'none'", "object-src 'none'", "base-uri 'none'", "form-action 'none'",
    // The isolated credential frame further restricts this to the single
    // validated Chat Completions address selected in the editor.
    "connect-src 'self' data: blob: https: http://localhost:* http://127.0.0.1:*",
  ].join('; '));
  if (req.headers.host!==host+':'+port) return res.writeHead(403).end();
  if (!['GET','HEAD'].includes(req.method)) return res.writeHead(405,{Allow:'GET, HEAD'}).end();
  let path;
  try { path=decodeURIComponent(req.url.split('?')[0]); }
  catch { return res.writeHead(400).end(); }
  if (req.url==='/') return res.writeHead(302,{Location:home}).end();
  if (path.endsWith('/')) path+='index.html';
  const file=files.get(path);
  if (!file) return res.writeHead(404).end();
  if (path.endsWith('/index.html')) {
    const params=new URL(req.url,'http://'+host).searchParams;
    if (params.get('provider')!=='deepseek') {
      params.set('provider','deepseek');
      return res.writeHead(302,{Location:path+'?'+params}).end();
    }
  }
  res.setHeader('Content-Type',types[extname(file)]);
  if (req.method==='HEAD') return res.end();
  const stream=createReadStream(file);
  stream.on('error',()=>res.destroy());
  res.on('close',()=>stream.destroy());
  stream.pipe(res);
});
server.on('error',error=>{
  console.error(error.code==='EADDRINUSE' ? 'El puerto '+port+' ya está ocupado.' : 'No se pudo iniciar la vista local.');
  process.exitCode=1;
});
server.listen(port,host,()=>console.log('Retrovisor · DeepSeek Flash · http://'+host+':'+port+home));
