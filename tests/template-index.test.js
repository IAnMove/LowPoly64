import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { INDEX_FILE, templateIndex } from '../scripts/build-template-index.mjs';

test('the template list matches the models (run `npm run templates:index` if not)', { timeout: 60000 }, async () => {
  assert.equal((await readFile(INDEX_FILE, 'utf8')).replaceAll('\r\n', '\n'), await templateIndex());
});
