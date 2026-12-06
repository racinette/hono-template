import assert from 'node:assert/strict';
import { test } from 'node:test';
import { keyHash } from '../../../../src/shared/functions/keyHash.js';

test('what is kept of a key is its SHA-256 in hexadecimal, as the table takes it', () => {
  assert.equal(
    keyHash('abc'),
    'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
  );
  assert.notEqual(keyHash('abd'), keyHash('abc'));
});
