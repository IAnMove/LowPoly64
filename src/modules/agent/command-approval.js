import { getToolDefinition } from './tool-catalog.js';
import { AgentCommandError, makeErrorResult, validateToolArguments } from './tool-validation.js';
import { findObjectByAgentId } from './agent-object-ids.js';
import { state } from '../shared/state.js';
import { getLang } from '../shared/i18n.js';

// Ends before the client gives up, so a late click never deletes anything.
const APPROVAL_MS = 50_000;
const lang = (es, en) => getLang() === 'es' ? es : en;

// confirm=true comes from the model, so it is not the user's answer. Returns
// null when the command can run and an error result when it cannot. The
// companion marks what the user already approved in the chat panel.
export async function approveCommand({ name, args, approved }) {
  if (approved === true || !getToolDefinition(name)?.requiresConfirmation) return null;
  let objects;
  try {
    objects = validateToolArguments(name, args || {}).ids.map((id) => findObjectByAgentId(state.userObjects, id)).filter(Boolean);
  } catch {
    return null; // The command itself reports what is wrong.
  }
  if (!objects.length) return null;
  const { askDialog } = await import('../shared/ask-dialog.js');
  const count = objects.length;
  const answer = await askDialog({
    title: count === 1
      ? lang('Una IA quiere borrar un objeto', 'An AI wants to delete an object')
      : lang(`Una IA quiere borrar ${count} objetos`, `An AI wants to delete ${count} objects`),
    items: objects.map((object) => object.name || lang('Sin nombre', 'Unnamed')),
    body: lang('Si los borras, puedes recuperarlos con Ctrl+Z.', 'If you delete them, Ctrl+Z brings them back.'),
    ok: lang('Borrar', 'Delete'),
    cancel: lang('No borrar', 'Keep'),
    danger: true,
    signal: AbortSignal.timeout(APPROVAL_MS),
  });
  return answer ? null : makeErrorResult(name, new AgentCommandError('USER_DENIED', 'The user did not approve this deletion.'));
}
