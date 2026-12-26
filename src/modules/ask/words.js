// What the sentence itself says about the look and the language.
const PUPPET = /\b(?:marionetas?|t[ií]teres?|guiñol|puppets?|muppets?)\b/i;
const DARK = /\b(?:oscur[oa]s?|t[ée]tric[oa]s?|siniestr[oa]s?|g[óo]tic[oa]s?|cripta|macabr[oa]s?|dark|gothic|creepy|sinister|spooky)\b/i;
const SWEET = /\b(?:cute|kawaii|adorables?|achuchables?|cuquis?|cuddly)\b/i;

/** The style that a sentence asks for. Without a word about it, the first one of the list. */
export function styleFor(text, styles) {
  const has = id => styles.some(style => style.id === id) ? id : undefined;
  if (PUPPET.test(text)) return has(DARK.test(text) ? 'marioneta-cripta' : SWEET.test(text) ? 'marioneta-cute' : 'marioneta-espuma') ?? has('espuma');
  return (SWEET.test(text) ? has('cute') : undefined) ?? styles[0]?.id;
}

const SPANISH = /[ñ¿¡]|(?:^|\s)(?:una?|unos|unas|con|el|los|las|del|en|que|y|su|sus|dos|tres|cuatro|para|por|sobre|delante)(?=\s|$)/i;
const ENGLISH = /(?:^|\s)(?:an?|the|with|and|of|in|on)(?=\s|$)/i;

/** Small models drift to the language of their examples unless the last thing they read names another. */
export function inItsLanguage({ instructions, brief }, text) {
  const language = SPANISH.test(text) ? 'Spanish' : ENGLISH.test(text) ? 'English' : 'the language of the request';
  return {
    instructions: instructions.replaceAll(' in Spanish', ' in ' + language),
    brief: `${brief}\n\n(Write every name, title, description and phrase in ${language}, whatever the language of the examples. Keep the keys and the words of the lists as given.)`,
  };
}
