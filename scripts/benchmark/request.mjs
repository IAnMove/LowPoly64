import { readFileSync } from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
import { readDirectJSON } from '../../src/modules/agent/direct-json.js';
import { directInstructions } from '../../src/modules/agent/deepseek-plan.js';
import { directTarget, resemblesSecret, privateEndpoint, outputLimits } from '../../src/modules/agent/direct-target.js';

export const goURL = 'https://opencode.ai/inference/go/openai/v1/chat/completions';
export const digest = value => createHash('sha256').update(value).digest('hex');
const loopback = { hostname:'127.0.0.1', protocol:'http:', port:'0', origin:'http://127.0.0.1:0' };

export function destination(address, model, allowPrivate = false) {
  const approved=allowPrivate?privateEndpoint(address,loopback):undefined;
  return directTarget(address,model,loopback,undefined,approved).endpoint;
}

// The original prompts stay fixed even as the live workshop gets better.
// Store instructions alone, never provider configuration or model answers.
const baseline=JSON.parse(readFileSync(new URL('./rv-01-guides.json',import.meta.url),'utf8'));
export const efforts=Object.freeze(['default','none','off','minimal','low','medium','high','xhigh','max']);
export { outputLimits };
export const drawingGuides=Object.freeze({draw:'sections','draw-curves':'curves','draw-relief':'relief','draw-contour':'contour','draw-anchors':'anchors','draw-paint':'paint'});
function defaultGuide(item) {
  return item.free ? Object.keys(drawingGuides).find(id=>drawingGuides[id]===item.technique)??'draw' : 'current';
}
export function assignment(item, effort='low', guide=defaultGuide(item), maxTokens=8192) {
  if (!outputLimits.includes(maxTokens)) throw Error('Límite de salida desconocido. Usa '+outputLimits.join(', ')+'.');
  if (!efforts.includes(effort)) throw Error('Esfuerzo desconocido. Usa '+efforts.join(', ')+'.');
  const free=typeof guide==='string' && Object.hasOwn(drawingGuides,guide);
  if (guide!=='current' && !free && (guide!=='rv-01'||!Object.hasOwn(baseline,item.id))) throw Error('Guía desconocida.');
  const {profile,brief,body,art}=item;
  const instructions=guide==='rv-01'?baseline[item.id]:directInstructions(profile,false,brief,undefined,{body,art,free,maxTokens,technique:free?drawingGuides[guide]:undefined});
  const payload={
    messages:[{role:'system',content:instructions},{role:'user',content:brief}],
    max_tokens:maxTokens, stream:false,
    ...(effort==='off'?{thinking:{type:'disabled'}}:effort!=='default'?{reasoning_effort:effort}:{}),
  };
  return { payload, hash:digest(JSON.stringify(payload)) };
}

// The earliest receipts predate the guide field. Accept either known
// fingerprint for those only and still check the complete request body.
export function expectedAssignment(item,effort,hash,guide,maxTokens) {
  const job=assignment(item,effort,guide,maxTokens);
  return guide===undefined && hash!==job.hash?assignment(item,effort,'rv-01',maxTokens):job;
}

async function bodyJSON(response) {
  const buffers=[];
  let size=0;
  for await(const data of response.body) {
    size+=data.byteLength;
    if (size>262_144) throw Error('Response limit');
    buffers.push(data);
  }
  return JSON.parse(Buffer.concat(buffers).toString('utf8'));
}

const count = n=>Number.isSafeInteger(n)&&n>=0?n:null;
export function receipt(doc, key) {
  const choice=doc?.choices?.[0], row=doc?.usage;
  const text=choice?.message?.content;
  const result={
    ...(typeof doc?.model==='string' && /^[a-zA-Z0-9._:/-]{1,128}$/.test(doc.model) &&
      !resemblesSecret(doc.model) && !(key&&doc.model.includes(key)) ? {returnedModel:doc.model}:{}),
    ...(choice?.finish_reason===undefined?{}:{finish:['stop','length','tool_calls','content_filter','end_turn'].includes(choice.finish_reason)?choice.finish_reason:'unknown'}),
    tokens:{input:count(row?.prompt_tokens), output:count(row?.completion_tokens),
      reasoning:count(row?.completion_tokens_details?.reasoning_tokens??row?.reasoning_tokens),
      cached:count(row?.prompt_tokens_details?.cached_tokens??row?.prompt_cache_hit_tokens)},
  };
  // No headers, provider diagnostics, chain-of-thought or auxiliary fields.
  if (![undefined,'stop','length'].includes(result.finish)) return {...result,error:'UNSUPPORTED_FINISH'};
  if (typeof text!=='string'||!text.trim()) return {...result, error:result.finish==='length'?'LENGTH':'EMPTY'};
  if (text.length>65536) return {...result,error:'TOO_LONG'};
  if ((key&&text.includes(key)) || resemblesSecret(text) || /<think\b|<\/think>/i.test(text))
    return {...result,error:'PRIVATE_OUTPUT'};
  // Check escaped text even when it arrives inside a Markdown code fence or
  // a slightly malformed response. Avoid disclosing reflected credentials.
  const unescaped=text.replace(/\\u([\da-f]{4})/gi,(_,hex)=>String.fromCharCode(parseInt(hex,16)));
  if ((key&&unescaped.includes(key)) || resemblesSecret(unescaped) || /<\/?think\b/i.test(unescaped))
    return {...result,error:'PRIVATE_OUTPUT'};
  let decoded;
  try {decoded=JSON.stringify(readDirectJSON(text).value);} catch { /* may still be useful as an invalid response */ }
  if(decoded && ((key&&decoded.includes(key))||resemblesSecret(decoded))) return {...result,error:'PRIVATE_OUTPUT'};
  return {...result, content:text, ...(result.finish==='length'?{error:'LENGTH'}:{})};
}

export async function infer({endpoint,model,key,payload,timeout=payload?.max_tokens>8192?480000:300000,send=fetch}) {
  const start=performance.now();
  const elapsed=()=>Math.round(performance.now()-start);
  const signal=AbortSignal.timeout(timeout);
  try {
    const response=await send(endpoint,{
      method:'POST', redirect:'error', signal,
      headers:{
        'content-type':'application/json',
        'user-agent':'retrovisor-workshop/1.0',
        // Each benchmark brief is a separate, one-message conversation.
        ...(endpoint===goURL?{'x-opencode-session':randomUUID()}:{}),
        ...(key?{authorization:'Bearer '+key}:{}),
      },
      body:JSON.stringify({model,...payload}),
    });
    if(!response.ok) {
      // Report only a small, predetermined category. Gateways can reflect
      // credentials or prompt fragments in arbitrary error strings.
      let reason;
      try {
        const error=(await bodyJSON(response))?.error;
        const message=String(error?.message??'');
        reason=['reasoning_effort','max_tokens','unsupported model','model not found',
          'region','subscription','insufficient','rate limit','endpoint','session',
          'thinking','temperature','stream'].find(term=>message.toLowerCase().includes(term));
      } catch { /* an empty or non-JSON upstream error is fine */ }
      return {ms:elapsed(),error:'HTTP_'+response.status,...(reason?{reason}:{})};
    }
    const result=receipt(await bodyJSON(response),key);
    return {ms:elapsed(),...result};
  } catch (error) {
    const code=error?.cause?.code;
    const reason=['UND_ERR_CONNECT_TIMEOUT','UND_ERR_HEADERS_TIMEOUT','ENOTFOUND','ECONNRESET','EAI_AGAIN','ECONNREFUSED','UND_ERR_SOCKET'].includes(code)?code:
      error instanceof SyntaxError?'INVALID_JSON':undefined;
    return {ms:elapsed(),error:signal.aborted?'TIMEOUT':'TRANSPORT_OR_JSON',...(reason?{reason}:{})};
  }
}
