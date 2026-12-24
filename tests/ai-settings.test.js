import test from 'node:test';
import assert from 'node:assert/strict';
import { forgetKeys, readSettings, validKey, writeSettings } from '../src/modules/ask/settings.js';

const store = (start = {}) => {
  const data = { ...start };
  return { data, getItem: name => data[name] ?? null, setItem: (name, value) => { data[name] = String(value); }, removeItem: name => { delete data[name]; } };
};
const KEY = 'sk-fictitious-test-only', AT = { url: 'https://api.deepseek.com/chat/completions', model: 'deepseek-flash' };

test('the key is remembered with its address and one call deletes it', () => {
  const storage = store();
  writeSettings({ ...AT, key: KEY, images: 'sk-pictures-test-only' }, storage);
  assert.deepEqual(readSettings(storage), { ...AT, key: KEY, images: 'sk-pictures-test-only', remember: true });
  forgetKeys(storage);
  assert.deepEqual(readSettings(storage), { ...AT, remember: true });
  assert.ok(!JSON.stringify(storage.data).includes('sk-'));
});

test('without «remember» the key never reaches the storage and lasts for the visit', () => {
  const storage = store();
  writeSettings({ ...AT, key: KEY, remember: false }, storage);
  assert.ok(!JSON.stringify(storage.data).includes(KEY));
  assert.equal(readSettings(storage).key, KEY);
  // Changing something else does not write it either.
  writeSettings({ model: 'other' }, storage);
  assert.ok(!JSON.stringify(storage.data).includes(KEY));
  assert.equal(readSettings(storage).key, KEY);
  writeSettings({ remember: true }, storage);
  assert.ok(storage.data['retrovisor.ai.v1'].includes(KEY));
  forgetKeys(storage);
});

test('the address of the first ask box moves to the shared settings, and damaged data is ignored', () => {
  const storage = store({ 'retrovisor.ask.v1': JSON.stringify(AT) });
  assert.deepEqual(readSettings(storage), { ...AT, remember: true });
  writeSettings({ key: KEY }, storage);
  assert.equal(storage.data['retrovisor.ask.v1'], undefined);
  assert.equal(readSettings(storage).url, AT.url);
  for (const raw of ['{', 'null', '[]', '{"key":5,"url":{},"trust":1}']) assert.deepEqual(readSettings(store({ 'retrovisor.ai.v1': raw })), { remember: true });
});

test('a key of DeepSeek or OpenAI starts with sk-, and no key has spaces', () => {
  assert.ok(validKey(KEY, true) && validKey('any.compatible+key', false));
  for (const bad of ['', 'any.compatible+key', 'sk-with space-inside']) assert.ok(!validKey(bad, true));
  assert.ok(!validKey('two words', false));
});
