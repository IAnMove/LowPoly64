// Public builds never probe the visitor's loopback interface. The direct
// preview uses this exact path on localhost too, including in development.
export function localAgentEnabled(location = globalThis.location) {
  if (!location) return false;
  return ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)
    && new URLSearchParams(location.search).get('provider') !== 'deepseek';
}
