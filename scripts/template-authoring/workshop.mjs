// Reproduce the original inputs to finishes/ without relying on the current checkout.
// Only maintainers rebuilding the snapshot need the two commits in their git history.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import JSZip from 'jszip';

const root = fileURLToPath(new URL('../../', import.meta.url));
const workshop = '51e67c0a8ece8a7b9f771c3de6e7cbca770fb607';
const studio = 'f1bcf4bd2d4371f4074b79370c715eae6aecf8a4';
const directory = 'src/data/templates/';
const git = (...args) => execFileSync('git', args, { cwd: root, maxBuffer: 32 * 1024 * 1024 });
const files = git('diff', '--diff-filter=M', '--name-only', workshop, studio, '--', directory)
  .toString().split(/\r?\n/).filter(path => path.endsWith('.json')).sort();
const archive = await JSZip.loadAsync(git('archive', '--format=zip', workshop, directory));
const groups = { bases: [], characters: [] };
for (const path of files) {
  const definition = JSON.parse(await archive.file(path).async('string'));
  const key = path.slice(directory.length);
  const rows = key.startsWith('characters/') ? groups.characters : groups.bases;
  rows.push('  ' + JSON.stringify(key) + ': ' + JSON.stringify(definition));
}
for (const [family, rows] of Object.entries(groups)) {
  const destination = new URL('../../src/data/workshop-' + family + '.json', import.meta.url);
  const contents = '{\n' + rows.join(',\n') + '\n}\n';
  if (process.argv.includes('--check')) {
    assert.ok(fs.readFileSync(destination, 'utf8').replace(/\r\n/g, '\n') === contents, 'Workshop sources have changed for ' + family);
  } else {
    fs.writeFileSync(destination, contents);
  }
}
console.log('Workshop templates with independent geometry:', files.length);
