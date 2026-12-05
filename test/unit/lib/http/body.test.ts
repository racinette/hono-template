import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { bodyOf } from '../../../../src/lib/http/body.js';

const sent = (
  body: string | Uint8Array<ArrayBuffer> | null,
  headers: Record<string, string> = {},
) =>
  new Request('http://localhost/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body,
  });

describe('the body of a request', () => {
  test('is the JSON it has, whatever is said after its type', async () => {
    assert.deepEqual(await bodyOf(sent('{"a":[1,"b",null]}'), 100), {
      json: { a: [1, 'b', null] },
    });
    assert.deepEqual(
      await bodyOf(
        sent('"é"', { 'Content-Type': 'Application/JSON; charset=utf-8' }),
        100,
      ),
      { json: 'é' },
    );
  });

  test('is of another type where it says another, or none', async () => {
    for (const type of ['text/plain', 'application/json-seq', ''])
      assert.equal(
        await bodyOf(sent('{}', { 'Content-Type': type }), 100),
        'otherType',
      );
  });

  test('is too large where it says more bytes than it may have, or has them without saying', async () => {
    assert.equal(
      await bodyOf(sent('{}', { 'Content-Length': '101' }), 100),
      'tooLarge',
    );
    const long = JSON.stringify('a'.repeat(100));
    assert.equal(await bodyOf(sent(long), 100), 'tooLarge');
    // As many as it may have are read.
    const whole = JSON.stringify('a'.repeat(98));
    assert.deepEqual(await bodyOf(sent(whole), 100), { json: 'a'.repeat(98) });
  });

  test('is no JSON where it does not read, is no text, or is not there', async () => {
    assert.equal(await bodyOf(sent('{"a":'), 100), 'noJson');
    assert.equal(
      await bodyOf(sent(new Uint8Array([0x22, 0xff, 0x22])), 100),
      'noJson',
    );
    assert.equal(await bodyOf(sent(null), 100), 'noJson');
  });
});
