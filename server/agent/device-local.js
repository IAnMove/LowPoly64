// Repository-only Vite development plugin. No runtime import from the app,
// production preview, CLI, export kit or zip. The browser never gets the key.
import { createHmac, randomBytes } from 'node:crypto';
import { lstatSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseEnv } from 'node:util';
import { DEEP_TOKENS, deepEffort, directTarget, privateEndpoint, resemblesSecret, outputLimits as limits } from '../../src/modules/agent/direct-target.js';
import { localModelsURL } from '../../src/modules/agent/key-document.mjs';
import { readDirectJSON, readAnswerStream } from '../../src/modules/agent/direct-json.js';

const route='/__retrovisor_device/';
const home={hostname:'127.0.0.1',protocol:'http:'};
// Two providers on the internet, by their exact HTTPS address. The key travels
// encrypted from Node to that origin only. Any other remote address is refused.
const provider=address=>/^https:\/\/api\.(?:nan\.builders|deepseek\.com)(?:\/v1(?:\/chat\/completions)?)?\/?$/.test(address);
const loopback=ip=>['127.0.0.1','::1','::ffff:127.0.0.1'].includes(ip);
const idOK=id=>typeof id==='string' && /^[a-zA-Z0-9@_][a-zA-Z0-9_.:@+/-]{0,199}$/.test(id) &&
  !id.includes('//') && !resemblesSecret(id);

export function deviceConfig(root,salt,port) {
  try {
    const dir=join(root,'.retrovisor'), file=join(dir,'.env');
    if(!lstatSync(dir).isDirectory())return;
    const stat=lstatSync(file);
    if(!stat.isFile() || stat.size>16384)return;
    const source=readFileSync(file,'utf8');
    // No expansion from process.env and no VITE_ variables.
    const {RETROVISOR_LOCAL_URL:address,RETROVISOR_LOCAL_MODEL:model,
      RETROVISOR_LOCAL_API_KEY:own='',NAN_API_KEY:nan,RETROVISOR_LOCAL_TRUST_HTTP:trust,
      RETROVISOR_LOCAL_REASONING:effort,RETROVISOR_LOCAL_MAX_TOKENS:budget}=parseEnv(source);
    // The key of another server never goes to nan.builders by mistake.
    const key=nan && /^https:\/\/api\.nan\.builders(?:\/|$)/.test(address)?nan:own;
    if(!idOK(model) || !address || (key && (!/^[\x21-\x7e]{1,2048}$/.test(key) ||
        model.includes(key) || address.includes(key))))return;
    const lan=privateEndpoint(address,home);
    const remote=provider(address);
    if(remote ? !key : lan ? trust!=='true' || !key :
        !/^http:\/\/(?:127\.0\.0\.1|localhost):[1-9]\d{0,4}(?:\/v1(?:\/chat\/completions)?\/?)?$/.test(address))return;
    const page={...home,port:String(port)};
    const t=directTarget(address,model,page,effort,lan,Number(budget));
    if(!(remote || localModelsURL(t)) || (effort && effort!==t.reasoning) ||
       (budget && String(t.maxTokens)!==budget))return;
    const ticket=createHmac('sha256',salt).update(String(port)+'\0'+source).digest('hex');
    return {key,profile:{endpoint:t.endpoint,model,reasoning:t.reasoning,maxTokens:t.maxTokens,ticket,
      hasKey:Boolean(key)}};
  } catch { /* Missing or invalid settings must never be logged. */ }
}

const count=n=>Number.isSafeInteger(n) && n>=0 && n<=10000000?n:0;
function result(doc,key,model) {
  const answer=doc?.choices?.[0], row=doc?.usage, text=answer?.message?.content;
  const reasoning=row?.completion_tokens_details?.reasoning_tokens ?? row?.reasoning_tokens;
  const usage={input:count(row?.prompt_tokens),output:count(row?.completion_tokens),
    reasoning:reasoning===count(reasoning)?reasoning:null,
    cached:count(row?.prompt_cache_hit_tokens ?? row?.prompt_tokens_details?.cached_tokens)};
  if(typeof doc?.model==='string' && doc.model.trim() && doc.model.trim()!==model)usage.modelMismatch=true;
  if(answer?.finish_reason==='length') {
    const empty=text==null || typeof text==='string' && !text.trim();
    if(empty && usage.output && usage.reasoning===usage.output)usage.reasoningOnly=true;
    if(!empty&&typeof text==='string'&&(!key||!text.includes(key))){
      try{
        const {value}=readDirectJSON(text,{truncated:true});
        const clean=JSON.stringify(value);
        if((!key||!clean.includes(key))&&!resemblesSecret(clean)&&!/<\/?think\b/i.test(clean))
          return {error:'length',usage,partial:value};
      }catch{ /* Keep the ordinary length error. */ }
    }
    return {error:usage.reasoningOnly?'reasoning_length':empty?'empty_length':'length',usage};
  }
  if(!['stop',undefined].includes(answer?.finish_reason) || typeof text!=='string' ||
      (key && text.includes(key)))return {error:'invalid',usage};
  try {
    const {value,adjusted}=readDirectJSON(text,{describe:true});
    const clean=JSON.stringify(value);
    if((key && clean.includes(key)) || resemblesSecret(clean) || /<\/?think\b/i.test(clean))
      return {error:'invalid',usage};
    return {value,adjusted,usage};
  } catch {return {error:'invalid',usage};}
}

async function json(stream,limit) {
  const chunks=[];
  let size=0;
  for await(const data of stream) {
    size+=data.byteLength;
    if(size>limit)throw Error();
    chunks.push(data);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

function prompt(data,profile,key) {
  if(!data || Array.isArray(data) || Object.keys(data).some(k=>
      !['model','instructions','brief','image','textReview','reasoning','maxTokens','deep'].includes(k)))return;
  const {model,instructions,brief,image,reasoning,maxTokens}=data;
  if(data.textReview!==undefined && (data.textReview!==true || image!==undefined))return;
  const deep=data.deep===true && maxTokens===DEEP_TOKENS;
  if(!idOK(model) || !(deep || limits.includes(maxTokens)) || typeof instructions!=='string' ||
    !instructions.trim() || instructions.length>12000 || typeof brief!=='string' || !brief.trim() ||
    brief.length>(image||data.textReview?49152:4000) || resemblesSecret(brief) || resemblesSecret(instructions) ||
    (key && [brief,instructions,model].some(v=>v.includes(key))) ||
    (image!==undefined && (typeof image!=='string' || image.length>524288 ||
     !/^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]+={0,2}$/.test(image))))return;
  const target=directTarget(profile.endpoint,model,home,reasoning,profile.endpoint,deep?undefined:maxTokens);
  if(target.reasoning!==reasoning || !deep && target.maxTokens!==maxTokens)return;
  // Only the exact models that are known to reason well, and always in pieces.
  if(data.deep!==undefined && (!deep || !deepEffort(target)))return;
  const content=image?[{type:'text',text:brief},{type:'image_url',image_url:{url:image}}]:brief;
  return {model,max_tokens:maxTokens,stream:data.deep===true,...(data.deep?{stream_options:{include_usage:true},thinking:{type:'enabled'},response_format:{type:'json_object'}}:{}),messages:[{role:'system',content:instructions},{role:'user',content}],
    ...(reasoning && reasoning!=='default'?{reasoning_effort:reasoning}:{})};
}

// Two fixed operations. Re-read the destination at each use, require the
// current local page, never accept a browser-supplied URL, key or headers.
export function deviceService({root,address,send=fetch}) {
  const salt=randomBytes(32);
  let busy=false;
  function local() {
    const bound=address();
    return loopback(bound?.address) && Number.isInteger(bound.port)?bound:undefined;
  }
  function metadata() {
    const bound=local();
    if(bound)return deviceConfig(root,salt,bound.port)?.profile;
  }
  async function handle(req,res,next) {
    if(!req.url.startsWith(route))return next();
    const bound=local();
    const list=req.url===route+'models';
    res.setHeader('Cache-Control','no-store');
    res.setHeader('Cross-Origin-Resource-Policy','same-origin');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Content-Security-Policy',"default-src 'none'; frame-ancestors 'none'");
    const blocked=()=>res.writeHead(404).end();
    const h=req.headers;
    if(!bound || (!list && req.url!==route+'generate') || req.method!=='POST' ||
       !loopback(req.socket.remoteAddress) || !['127.0.0.1','localhost','[::1]'].some(host=>h.host===host+':'+bound.port) ||
       h.origin!=='http://'+h.host || h['sec-fetch-site']!=='same-origin' || h['sec-fetch-dest']!=='empty' ||
       h['content-type']!=='application/json' || h.authorization || h.forwarded || h['x-forwarded-for'] || h['x-forwarded-host'])
      return blocked();
    const config=deviceConfig(root,salt,bound.port);
    if(!config || h['x-retrovisor-device']!==config.profile.ticket)return blocked();
    const {profile,key}=config;
    function finish(data) {
      if(res.destroyed || res.writableEnded)return;
      const text=JSON.stringify(data);
      res.setHeader('Content-Type','application/json; charset=utf-8');
      // The response allowlist above also covers provider errors and
      // reasoning. Do not echo a credential even in a model name or label.
      res.end(key && text.includes(key)?'{"error":"invalid"}':text);
    }
    if(busy)return finish({error:'429'});
    busy=true;
    const job=new AbortController();
    const abort=()=>job.abort();
    res.on('close',abort);
    let timer;
    try {
      let payload;
      try {
        const data=await json(req,list?64:786432);
        if(list) {
          if(JSON.stringify(data)!=='{}')return finish({error:'input'});
        } else {
          payload=prompt(data,profile,key);
          if(!payload)return finish({error:'input'});
        }
      } catch {return finish({error:'input'});}
      if(job.signal.aborted)return;
      timer=setTimeout(abort,list?12000:payload.max_tokens>8192?480000:180000);
      const response=await send(list?new URL('/v1/models',profile.endpoint).href:profile.endpoint,{
        method:list?'GET':'POST',redirect:'error',signal:job.signal,
        headers:{...(key?{Authorization:'Bearer '+key}:{}),...(list?{}:{'Content-Type':'application/json'})},
        ...(payload?{body:JSON.stringify(payload)}:{}),
      });
      if(!response.ok) {
        await response.body?.cancel();
        return finish({error:String(response.status)});
      }
      const doc=payload?.stream && /event-stream/i.test(response.headers.get('content-type') ?? '')?await readAnswerStream(response.body):await json(response.body,262144);
      if(!list)return finish(result(doc,key,payload.model));
      if(!Array.isArray(doc?.data))return finish({error:'invalid'});
      const ids=new Set();
      for(const row of doc.data) {
        if(idOK(row?.id) && !(key&&row.id.includes(key)))ids.add(row.id);
        if(ids.size>=128)break;
      }
      finish({ids:[...ids]});
    } catch {finish({error:job.signal.aborted?'timeout':'network'});}
    finally {
      clearTimeout(timer);
      res.off('close',abort);
      busy=false;
    }
  }
  return {metadata,handle};
}

export function devicePlugin() {
  let service;
  return {
    name:'retrovisor-private-device',
    apply:(_,env)=>env.command==='serve' && env.mode==='development' && process.env.NODE_ENV!=='production',
    configureServer(server) {
      if(server.config.isProduction || !server.httpServer)return;
      service=deviceService({root:server.config.root,address:()=>server.httpServer.address()});
      server.middlewares.use(service.handle);
    },
    transformIndexHtml(html,ctx) {
      if(!ctx.server || ctx.path!=='/index.html')return;
      const profile=service?.metadata();
      if(!profile)return;
      return [{tag:'meta',attrs:{name:'retrovisor-device',content:Buffer.from(JSON.stringify(profile)).toString('base64')},injectTo:'head'}];
    },
  };
}
