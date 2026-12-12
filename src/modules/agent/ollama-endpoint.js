// The browser and companion both validate overrides. Only literal LAN, VPN or
// loopback addresses are accepted, so a DNS change cannot retarget a request.
export function normalizeOllamaEndpoint(value) {
  const invalid = (message = 'Usa una IP privada o localhost, por ejemplo 192.168.1.50:11434.') => {
    throw Object.assign(new Error(message), { code: 'INVALID_PROVIDER_URL' });
  };
  if (typeof value !== 'string' || value.length > 256) invalid();
  const raw = value.trim();
  const match = /^(?:(https?):\/\/)?(localhost|\d{1,3}(?:\.\d{1,3}){3}|\[[\da-f:]+\])(?::(\d{1,5}))?\/?$/i.exec(raw);
  if (!match) invalid();
  const [, scheme, host, port] = match;
  const number = Number(port || (scheme ? (scheme.toLowerCase() === 'https' ? 443 : 80) : 11434));
  if (!number || number > 65535) invalid('El puerto debe estar entre 1 y 65535.');
  let url;
  try {
    url = new URL((scheme || 'http') + '://' + host + ':' + number);
  } catch {
    invalid();
  }
  const ip = url.hostname;
  if (ip.startsWith('[')) {
    if (ip !== '[::1]' && !/^\[f[cd][0-9a-f]{2}:/.test(ip)) invalid();
  } else if (ip !== 'localhost') {
    if (ip !== host) invalid();
    const [a, b] = ip.split('.').map(Number);
    if (!(a === 127 || a === 10 || (a === 192 && b === 168)
      || (a === 172 && b >= 16 && b <= 31) || (a === 100 && b >= 64 && b <= 127))) invalid();
  }
  return url.origin;
}
