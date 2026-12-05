import assert from 'node:assert/strict';
import { test } from 'node:test';
import { z } from 'zod';
import { jsonOf, textOf } from '../../../../src/lib/http/json.js';

test('JSON is read as it is, but for a text with a NUL, which no database holds', () => {
  assert.deepEqual(jsonOf('{"a":[1,"b",null]}'), { a: [1, 'b', null] });
  assert.throws(() => jsonOf('{"a":'), SyntaxError);
  assert.throws(() => jsonOf('{"a":["b\\u0000"]}'), /A text has a NUL\./);
});

test('an answer’s body is written by the schema of its status, and is none where that has none', () => {
  const moment = z.codec(z.string(), z.date(), {
    decode: (text) => new Date(text),
    encode: (held) => held.toISOString(),
  });
  const answers = { 200: z.object({ at: moment }), 204: null };
  const sent = (status: number, body: unknown) =>
    textOf(answers, { status, body, headers: {} });
  assert.equal(
    sent(200, { at: new Date(0) }),
    '{"at":"1970-01-01T00:00:00.000Z"}',
  );
  assert.equal(sent(204, null), null);
  assert.throws(() => sent(200, { at: 'then' }), z.ZodError);
  assert.throws(() => sent(404, null), /The status 404 is not declared\./);
});
