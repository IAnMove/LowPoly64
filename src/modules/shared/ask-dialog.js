import './ask-dialog.css';
import { getLang } from './i18n.js';

const lang = (es, en) => getLang() === 'es' ? es : en;

function node(tag, text) {
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  return element;
}

// Resolves to null when dismissed, to the text of the field if there is one,
// and to true otherwise. `submit` can return an error to keep it open.
export function askDialog({ title, body = '', items = [], field = null, ok, cancel, danger = false, submit = null, signal = null }) {
  return new Promise((resolve) => {
    const dialog = node('dialog');
    dialog.className = 'rv-ask';
    if (danger) dialog.dataset.danger = '';
    const heading = node('h2', title);
    heading.id = 'rv-ask-' + crypto.randomUUID();
    dialog.setAttribute('aria-labelledby', heading.id);
    const form = node('form');
    form.method = 'dialog';
    form.append(heading);
    if (body) form.append(node('p', body));
    if (items.length) {
      const list = node('ul');
      list.append(...items.map((item) => node('li', item)));
      form.append(list);
    }
    let input = null;
    if (field) {
      const label = node('label', field.label);
      input = node('input');
      Object.assign(input, { type: 'text', value: field.value ?? '', maxLength: field.maxLength ?? 80, required: true, autocomplete: 'off', spellcheck: false });
      label.append(input);
      form.append(label);
    }
    const error = node('p');
    error.setAttribute('role', 'alert');
    const footer = node('footer');
    const no = node('button', cancel ?? lang('Cancelar', 'Cancel'));
    no.type = 'button';
    const yes = node('button', ok ?? lang('Aceptar', 'OK'));
    yes.value = 'ok';
    footer.append(no, yes);
    form.append(error, footer);
    dialog.append(form);

    const finish = (value) => {
      signal?.removeEventListener('abort', abort);
      dialog.close();
      dialog.remove();
      resolve(value);
    };
    const abort = () => finish(null);
    no.onclick = abort;
    dialog.addEventListener('cancel', (event) => { event.preventDefault(); abort(); });
    // The editor shortcuts must not see what is typed here.
    dialog.addEventListener('keydown', (event) => event.stopPropagation());
    form.onsubmit = async (event) => {
      event.preventDefault();
      const value = input ? input.value.trim() : true;
      if (!value) return;
      yes.disabled = true;
      const problem = submit ? await submit(value) : '';
      yes.disabled = false;
      if (!dialog.isConnected) return;
      if (problem) {
        error.textContent = problem;
        input?.focus();
        return;
      }
      finish(value);
    };
    document.body.append(dialog);
    dialog.showModal();
    (input ?? (danger ? no : yes)).focus();
    if (signal?.aborted) abort();
    else signal?.addEventListener('abort', abort, { once: true });
  });
}
