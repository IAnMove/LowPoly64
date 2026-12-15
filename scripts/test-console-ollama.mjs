// Compare the guided workflow with an external model using the copyable guide
// and JSON mode. No automatic repair of the raw external-model response.
import fs from 'node:fs/promises';
import { requestObjectPlan } from '../server/agent/provider-client.js';
import { prepareConsoleBrief } from '../src/modules/consoles/brief.js';
import { consoleGuide, parseConsoleRecipe, consoleRecipe } from '../src/modules/consoles/templates.js';
import { resolveCast } from '../src/modules/character-studio/cast/catalog.js';
import { normalizeOllamaEndpoint } from '../src/modules/agent/ollama-endpoint.js';

const trials = [
  [
    'n64',
    'Mantén a Pipa en su isla, en otoño, con trenzas y chaqueta azul.',
    'autumn',
    { base: 'pipa', hair: 'braids', jacket: 'blue' },
  ],
  [
    'ps1',
    'Vega en el andén nevado. Chaqueta verde y sin mochila.',
    'snow',
    { base: 'vega', jacket: 'green', pack: 'none' },
  ],
  [
    'n64',
    'Primavera. Usa la base Tilo y ponle gorra, gafas redondas y botas marrones.',
    'spring',
    { base: 'tilo', hat: 'cap', glasses: 'round', boots: 'brown' },
  ],
  [
    'ps1',
    'Keep the rain. Use Vera as the base, with a radio backpack and a pink jacket.',
    'rain',
    { base: 'vera', jacket: 'pink', pack: 'radio' },
  ],
];
const direct = process.argv.includes('--direct');
const requested = process.argv.slice(2).filter((arg) => arg !== '--direct');
const models = requested.length ? requested : ['deepseek-r1:1.5b', 'qwen3:4b-instruct-2507-q4_K_M'];
const endpoint = normalizeOllamaEndpoint(process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434');
const rows = [];
await fs.mkdir('artifacts/consoles', { recursive: true });
for (const model of models) {
  for (const [id, brief, variant, expected] of trials) {
    const row = { model, id, brief, variant, expected };
    try {
      if (!direct) {
        const prepared = prepareConsoleBrief(
          consoleRecipe(id, undefined, id === 'n64' ? 'spring' : 'rain'),
          brief,
        );
        const generated = await requestObjectPlan({
          model,
          baseUrl: endpoint,
          kind: 'cast',
          brief: prepared.caption,
        });
        row.tokens = generated.outputTokens;
        row.choices = generated.choices;
        row.fixed = generated.fixed;
        row.recipe = prepared.apply(generated.plan);
      } else {
        const response = await fetch(endpoint + '/api/chat', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          signal: AbortSignal.timeout(120000),
          body: JSON.stringify({
            model,
            format: 'json',
            stream: false,
            think: false,
            messages: [
              {
                role: 'user',
                content: consoleGuide(id, undefined, id === 'n64' ? 'spring' : 'rain') + '\n' + brief,
              },
            ],
            options: { num_ctx: 2048, num_predict: 280, temperature: 0.1, seed: 42 },
          }),
        });
        const result = await response.json();
        if (!response.ok) throw Error(result.error || String(response.status));
        row.tokens = result.eval_count;
        row.raw = result.message.content;
        row.recipe = parseConsoleRecipe(JSON.parse(row.raw));
      }
      const actor = resolveCast(row.recipe.cast);
      row.missing = Object.entries(expected)
        .filter(([k, v]) => actor[k] !== v)
        .map(([k]) => k);
      if (row.recipe.console !== id) row.missing.push('console');
      if ((row.recipe.variant ?? (id === 'n64' ? 'spring' : 'rain')) !== variant) row.missing.push('variant');
    } catch (error) {
      row.error = error.message;
    }
    rows.push(row);
    console.log(model, id, variant, row.tokens, row.error || row.missing.join(', ') || 'OK');
    await fs.writeFile(
      'artifacts/consoles/ollama' + (direct ? '-direct' : '-guided') + '.json',
      JSON.stringify(rows, null, 2),
    );
  }
}
if (rows.some((row) => row.error)) process.exitCode = 1;
