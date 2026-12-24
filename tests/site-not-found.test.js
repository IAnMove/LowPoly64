import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Cloudflare Pages treats a site without a top-level 404.html as a single-page
// app: a missing script comes back as the home page with status 200.
test('the published site has its own not-found page', () => {
  const page = readFileSync(new URL('../public/404.html', import.meta.url), 'utf8');
  assert.match(page, /href="\/en\/"/);
  assert.match(page, /href="\/es\/"/);
  assert.doesNotMatch(page, /<script/);
});
