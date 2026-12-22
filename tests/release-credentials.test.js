import assert from 'node:assert/strict';
import test from 'node:test';
import { containsCredential } from '../src/modules/agent/direct-target.js';

// Built in pieces so no scanner mistakes these examples for real keys.
const fake = (prefix, length) => prefix + 'aB3'.repeat(20).slice(0, length);

test('a release file with a provider key is recognised', () => {
  for (const key of [fake('sk-', 30), fake('sk-proj-', 40), fake('gsk_', 40), fake('hf_', 34), fake('AI' + 'za', 35),
    fake('xai-', 40), fake('ghp_', 36), fake('github_pat_', 50), fake('glpat-', 20), 'AKIA' + 'A1'.repeat(8), 'Bearer ' + fake('', 30),
    '-----BEGIN ' + 'PRIVATE KEY-----', '-----BEGIN RSA ' + 'PRIVATE KEY-----']) {
    assert.equal(containsCredential(`const x="${key}";`), true, key.slice(0, 8));
  }
});

test('ordinary code with similar words is accepted', () => {
  for (const text of ['task-switching-between-many-things', 'sk-…', 'gsk_|hf_|AIza|Bearer', "'Bearer '+key", 'half_width', 'risk_assessment_of_the_scene_today'])
    assert.equal(containsCredential(text), false, text);
});
