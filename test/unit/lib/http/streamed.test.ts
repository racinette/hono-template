import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { z } from 'zod';
import {
  bounded,
  isStreamed,
  streamed,
} from '../../../../src/lib/http/streamed.js';

describe('a body that is no JSON', () => {
  const sent = (text: string | null) =>
    text === null ? null : new Response(text).body;

  test('is declared by its types and its most bytes, and known from a schema', () => {
    const declared = streamed({ types: ['image/png'], mostBytes: 10 });
    assert.deepEqual(declared, { types: ['image/png'], mostBytes: 10 });
    assert.ok(isStreamed(declared));
    assert.ok(!isStreamed(z.strictObject({ types: z.string() })));
    assert.ok(!isStreamed(null));
  });

  test('gives its bytes as they come, and none where it has none', async () => {
    const whole = bounded(sent('ten bytes!'), 10);
    assert.equal(await new Response(whole.stream).text(), 'ten bytes!');
    assert.ok(!whole.exceeded());
    const none = bounded(sent(null), 10);
    assert.equal(await new Response(none.stream).text(), '');
  });

  test('fails past the most bytes it may have, and says that it did', async () => {
    const more = bounded(sent('eleven bytes'), 10);
    await assert.rejects(
      new Response(more.stream).text(),
      /more than 10 bytes/,
    );
    assert.ok(more.exceeded());
  });
});
