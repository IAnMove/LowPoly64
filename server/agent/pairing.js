// A browser proves who it is once with a code shown in the terminal and then
// keeps its own key. The Origin header is not proof: any local program can
// write one. Only a hash of each browser key is kept on this side.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

// Without 0/O, 1/I/L or U, so the code survives being read aloud.
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTVWXYZ';
const MAX_BROWSERS = 20;
const MAX_FAILURES = 5;
const HASH = /^[a-f0-9]{64}$/;

const digest = (key) => crypto.createHash('sha256').update(key).digest('hex');
const plain = (code) => String(code ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');

function newCode() {
  const letters = Array.from({ length: 8 }, () => ALPHABET[crypto.randomInt(ALPHABET.length)]).join('');
  return letters.slice(0, 4) + '-' + letters.slice(4);
}

function readHashes(file) {
  try {
    const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
    return Array.isArray(saved?.browsers) ? saved.browsers.filter((hash) => HASH.test(hash)) : [];
  } catch {
    return [];
  }
}

export class BrowserPairing {
  constructor({ file = null, onCode = () => {} } = {}) {
    this.file = file;
    this.onCode = onCode;
    this.browsers = file ? readHashes(file) : [];
    this.failures = 0;
    this.code = newCode();
  }

  get size() {
    return this.browsers.length;
  }

  matches(key) {
    return typeof key === 'string' && key.length >= 32 && this.browsers.includes(digest(key));
  }

  // One use per code. After a few wrong tries the code changes, so trying
  // combinations never gets closer to the right one.
  pair(code) {
    const given = Buffer.from(plain(code));
    const expected = Buffer.from(plain(this.code));
    if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) {
      this.failures += 1;
      if (this.failures >= MAX_FAILURES) this.#rotate('failures');
      return null;
    }
    const key = crypto.randomBytes(32).toString('base64url');
    this.browsers = [...this.browsers, digest(key)].slice(-MAX_BROWSERS);
    this.#save();
    this.#rotate('paired');
    return key;
  }

  #rotate(reason) {
    this.failures = 0;
    this.code = newCode();
    this.onCode(this.code, reason);
  }

  #save() {
    if (!this.file) return;
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      fs.writeFileSync(this.file, JSON.stringify({ version: 1, browsers: this.browsers }) + '\n', { mode: 0o600 });
    } catch {
      // Pairing still works until the companion stops.
    }
  }
}
