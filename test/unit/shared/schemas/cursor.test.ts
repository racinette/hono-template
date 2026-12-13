/** A list's cursor: the position a page ended at, as opaque text, and what of a text does not read. */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { z } from 'zod';
import { cursorOf } from '../../../../src/shared/schemas/cursor.js';

const atSchema = z.codec(z.iso.datetime(), z.date(), {
  decode: (text) => new Date(text),
  encode: (at) => at.toISOString(),
});
const cursorSchema = cursorOf(z.object({ at: atSchema, name: z.string() }));
const textOf = (json: string) => Buffer.from(json).toString('base64url');

describe('a cursor', () => {
  test('is text a URL has as it is, and reads back as the position it was written of', () => {
    const position = { at: new Date(1_790_000_000_123), name: 'ž & ?' };
    const text = z.encode(cursorSchema, position);
    assert.equal(encodeURIComponent(text), text);
    assert.equal(
      text,
      textOf(
        JSON.stringify({ at: position.at.toISOString(), name: position.name }),
      ),
    );
    assert.deepEqual(z.decode(cursorSchema, text), position);
  });

  test('does not read where it is no text of a cursor, or its values are not the list’s', () => {
    for (const text of [
      '',
      'a',
      'a b',
      'abc',
      textOf('null'),
      textOf('{"name":"a"}'),
      textOf('{"at":"yesterday","name":"a"}'),
      textOf('{"at":"2026-01-01T00:00:00Z","name":5}'),
      textOf('{"at":"2026-01-01T00:00:00Z","name":"\\u0000"}'),
    ])
      assert.equal(cursorSchema.safeDecode(text).success, false, text);
  });
});
