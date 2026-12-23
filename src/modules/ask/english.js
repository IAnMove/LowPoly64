// The English of what can go wrong while asking. The editor's messages are in
// Spanish; here they are found by their code or by their words.
const byCode = (code, { provider = 'The provider', host = 'the server' } = {}) => ({
  400: 'Request refused. Check the model name and that it supports Chat Completions.',
  401: `${provider} refused the key. Use the API key of that service.`,
  402: `The ${provider} account does not have enough credit.`,
  403: 'The provider denied access to the API or to the model.',
  404: 'The address or the model was not found. Check both fields.',
  405: 'The address must accept Chat Completions POST requests.',
  422: 'The provider could not validate the request. Check the description and the model.',
  429: 'The request limit was reached. Wait a little and try again.',
  500: `${provider} has a temporary problem.`,
  503: 'The provider is busy. Try again later.',
  timeout: 'The request took too long. It may still have been charged.',
  empty_length: 'The output limit was reached before any design arrived. Try a model without reasoning.',
  reasoning_length: 'The model spent its whole reply on reasoning. Try a model without reasoning.',
  length: 'The model reached its output limit before finishing. Ask for fewer things.',
  input: 'Check your description. Do not include keys or private data in it.',
  invalid: 'The model did not return a complete design.',
  profile: 'The local profile has changed. Reload the page.',
  network: `Could not connect to ${host}. Check the address and that the provider accepts requests from the browser (CORS).`,
})[code];

const byWords = [
  [/^Parece una clave API/, 'That looks like an API key. Paste it only in the key field.'],
  [/^Indica la URL base/, 'Enter the base URL or the full Chat Completions path.'],
  [/^Usa una URL sin credenciales/, 'Use a URL without credentials, parameters, fragments or spaces.'],
  [/abre Retrovisor en localhost|^Para usar una clave/, 'To reach a model on this computer, open Retrovisor on localhost.'],
  [/en lugar de \[::1\]/, 'Use localhost or 127.0.0.1 instead of [::1].'],
  [/^Usa HTTPS/, 'Use HTTPS to send a key to another computer.'],
  [/^Usa el servidor de tu proveedor/, 'Use your provider’s server. Do not send keys to the Retrovisor site.'],
  [/^Este panel usa la API compatible/, 'This panel uses the OpenAI-compatible Chat Completions API. Enter the base URL or end it in /chat/completions.'],
  [/^Escribe el identificador de modelo/, 'Enter the model name that your provider gives, without spaces.'],
  [/^Termina la/, 'Finish the open edit first, then try again.'],
  [/^La ficha del personaje/, 'The character arrived incomplete. Try again.'],
  [/^Falta conectar un modelo/, 'Connect a model first: enter your key in “Ask for anything”.'],
];

const spanish = /[áéíóúñ¿¡«»·]|\b(?:el|la|los|las|una?|que|con|sin|para|de|del|no se)\b/i;

export function inEnglish(error, target) {
  const message = String(error?.message ?? error);
  return byCode(error?.code, target) ?? byWords.find(([words]) => words.test(message))?.[1]
    ?? (spanish.test(message) ? 'The model’s design could not be built. Try again, or describe it in another way.' : message);
}
