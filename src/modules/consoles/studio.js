import './viewer.css';
import { parseModelJSON } from '../viewport/json-import.js';
import { parseConsoleRecipe } from './templates.js';
import { requestStudioDesign, studioModel } from '../agent/design-client.js';
import { modelError, modelLine, openModelSettings } from '../ask/model.js';
import { prepareConsoleBrief } from './brief.js';
import { getLang } from '../shared/i18n.js';
import { speakEnglish } from '../shared/english.js';
import { disposeCast } from '../character-studio/cast/builder.js';
import { buildConsole, buildFriend, installConsole } from './build.js';
import { mountConsole } from './viewer.js';

export function openConsoleTemplate(id = 'n64', { plan, apply, installed } = {}) {
  if (document.getElementById('console-templates')) return;
  const dialog = document.createElement('dialog');
  dialog.id = 'console-templates';
  dialog.setAttribute('aria-labelledby', 'rv-game-name');
  speakEnglish(dialog);
  document.body.append(dialog);
  dialog.showModal();
  const close = () => {
    if (!dialog.isConnected) return;
    dialog.close();
    dialog.remove();
    dispose();
  };
  const dispose = mountConsole(dialog, {
    id,
    es: getLang() === 'es',
    plan,
    load: (recipe) => ({ ...buildConsole(recipe), friend: buildFriend(recipe.console) }),
    close,
    parse: (text) => parseConsoleRecipe(parseModelJSON(text)),
    link: slot => modelLine(slot, { other: () => studioModel()?.model }),
    connected: () => Boolean(studioModel()?.model),
    connect: openModelSettings,
    async design(current, brief, signal) {
      const prepared = prepareConsoleBrief(current, brief);
      if (!signal) {
        if (!prepared.matched)
          throw Error(
            getLang() === 'es'
              ? 'Prueba el ejemplo o describe un color, prenda o ambiente.'
              : 'Try the example or specify a colour, outfit or setting.',
          );
        return prepared.apply();
      }
      const answer = await requestStudioDesign(studioModel(), prepared.caption, signal, 'cast')
        .catch(error => { throw Error(modelError(error)); });
      return prepared.apply(answer.plan);
    },
    async glb(recipe) {
      const { exportGroupBuffer } = await import('../agent/glb-artifact.js');
      const { root } = buildConsole(recipe);
      try {
        return await exportGroupBuffer(root);
      } finally {
        disposeCast(root);
      }
    },
    edit(recipe) {
      close();
      if (apply) apply(recipe.cast);
      else window.openCastStudio({ plan: recipe.cast });
    },
    install(recipe) {
      installConsole(recipe);
      close();
      installed?.();
    },
  });
  // The browser can close it by itself, for example with Esc pressed twice.
  dialog.addEventListener('close', (event) => { if (event.target === dialog) close(); });
  dialog.addEventListener('cancel', (event) => {
    if (event.target === dialog) {
      event.preventDefault();
      close();
    }
  });
}
