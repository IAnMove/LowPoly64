// Also used by the local ZIP's read-only preview server.
export const loopback = hostname => ['localhost','127.0.0.1','[::1]'].includes(hostname);
// An optional local-only exception for a dedicated model on a home LAN.
// Literal RFC 1918 IPv4, explicit port and fixed API path. URL's shorthand
// forms (octal, integer, hostname, userinfo, escapes) are never accepted.
export function privateEndpoint(address,page=globalThis.location) {
  if(!loopback(page?.hostname) || page?.protocol!=='http:' || typeof address!=='string') return;
  const m=/^http:\/\/(\d{1,3}(?:\.\d{1,3}){3}):([1-9]\d{0,4})(?:\/v1(?:\/chat\/completions)?\/?)?$/.exec(address.trim());
  if(!m || Number(m[2])>65535) return;
  const octets=m[1].split('.').map(Number);
  if(octets.some(n=>n>255) || octets.join('.')!==m[1]) return;
  const [a,b]=octets;
  if(a!==10 && !(a===172 && b>=16 && b<=31) && !(a===192 && b===168)) return;
  return 'http://'+m[1]+':'+m[2]+'/v1/chat/completions';
}

// A catalogue can be read only beside a canonical local Chat Completions
// route. A gateway, redirect, remote URL or arbitrary path grants no access.
export function localModelsURL({endpoint,lan,local}) {
  if(!(lan || local) || !endpoint.endsWith('/v1/chat/completions')) return;
  const url=new URL(endpoint);
  if(url.pathname!=='/v1/chat/completions' || url.search || url.hash || url.username || url.password) return;
  if(lan ? privateEndpoint(endpoint,{hostname:'127.0.0.1',protocol:'http:'})!==endpoint :
    !loopback(url.hostname) || !['http:','https:'].includes(url.protocol)) return;
  return url.origin+'/v1/models';
}
export function localConnectSources(target) {
  return [target.endpoint,localModelsURL(target)].filter(Boolean).join(' ');
}

export function keyDocument(template,reader,target,nonce) {
  return template.replace('__JSON_READER__',()=>reader.replace('export function readDirectJSON','function readDirectJSON'))
    .replaceAll('__NONCE__',nonce)
    .replace('__ENDPOINT__',()=>localConnectSources(target))
    .replace('__CONFIG__',()=>btoa(JSON.stringify({...target,modelsURL:localModelsURL(target)})));
}
