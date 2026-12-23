// Writes src/data/template-index.json: the short list the editor shows before
// anybody picks a template. Run it after adding, renaming or moving one.
import { writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createServer } from 'vite';

export const INDEX_FILE = new URL('../src/data/template-index.json', import.meta.url);

export async function templateIndex() {
  const vite = await createServer({ configFile: false, root: fileURLToPath(new URL('..', import.meta.url)), appType: 'custom', logLevel: 'error', server: { middlewareMode: true, watch: null, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true, include: [] } });
  try {
    const { getTemplateRegistry } = await vite.ssrLoadModule('/src/modules/viewport/template-registry.js');
    const { hasFigure } = await vite.ssrLoadModule('/src/data/figures/index.js');
    const entry = (template) => {
      const role = String(template.assetRole || template._assetMeta?.role || '').trim();
      return { id: template.id, name: template.name, category: template.category, pieces: template.pieces.length, ...(role ? { role } : {}) };
    };
    const studio = new Map(getTemplateRegistry('studio').map((template) => [template.id, entry(template)]));
    const rows = getTemplateRegistry('workshop').map((template) => {
      const row = entry(template);
      const other = studio.get(row.id);
      const changes = Object.fromEntries(Object.entries(other).filter(([key, value]) => row[key] !== value));
      return { ...row, ...(hasFigure(row.id) ? { figure: true } : {}), ...(Object.keys(changes).length ? { studio: changes } : {}) };
    });
    return `[\n${rows.map((row) => JSON.stringify(row)).join(',\n')}\n]\n`;
  } finally {
    await vite.close();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const text = await templateIndex();
  await writeFile(INDEX_FILE, text);
  console.log(`${JSON.parse(text).length} templates, ${(text.length / 1024).toFixed(1)} KB`);
}
