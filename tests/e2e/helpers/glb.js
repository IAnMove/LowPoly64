import { expect } from '@playwright/test';

const read = file => {
  const length = file.readUInt32LE(12);
  return { json: JSON.parse(file.subarray(20, 20 + length)), binary: file.subarray(20 + length) };
};

// Chromium and Node may round the last digit of a power differently. Geometry
// and images must still match byte for byte, and every setting to 1e-12.
export function expectSameGLB(actual, expected) {
  const a = read(actual), b = read(expected);
  expect(a.binary.equals(b.binary), 'binary data').toBe(true);
  const compare = (left, right, path) => {
    if (typeof left === 'number' && typeof right === 'number') {
      expect(Math.abs(left - right), path).toBeLessThan(1e-12);
    } else if (left && right && typeof left === 'object' && typeof right === 'object') {
      expect(Object.keys(left), path).toEqual(Object.keys(right));
      for (const key of Object.keys(left)) compare(left[key], right[key], path + '/' + key);
    } else expect(left, path).toBe(right);
  };
  compare(a.json, b.json, '');
}
