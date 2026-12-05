import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { z } from 'zod';
import { canonicalUrl } from '../../../../src/lib/http/canonical.js';

/** A name as it is held, in lower case, however it is written. */
const name = z.codec(z.string(), z.string(), {
  decode: (written) => written.toLowerCase(),
  encode: (held) => held,
});
const schemas = {
  params: z.object({ order: name }),
  query: z.object({ by: name.optional(), most: z.string().default('10') }),
};
/** Where it is, of a request as it was read: its query with the default of what it left out. */
const where = (url: string, query: Record<string, unknown> = {}) => {
  const asked = new URL(url, 'http://localhost');
  const [, , , order = ''] = decodeURIComponent(asked.pathname).split('/');
  return canonicalUrl(
    {
      url: asked,
      path: '/api/orders/{order}',
      params: { order: order.toLowerCase() },
      query: { most: '10', ...query },
    },
    schemas,
  );
};

describe('where an answer is', () => {
  test('is nowhere else where each parameter is written as its schema writes it', () => {
    assert.equal(where('/api/orders/a-7'), null);
    assert.equal(where('/api/orders/a-7?by=title', { by: 'title' }), null);
    // One that is written in the URL's own way is the same.
    assert.equal(where('/api/orders/%61-7'), null);
  });

  test('is the path with each parameter as its schema writes it, and the query as it was', () => {
    assert.equal(where('/api/orders/A-7'), '/api/orders/a-7');
    assert.equal(
      where('/api/orders/A-7?by=title&other=1', { by: 'title' }),
      '/api/orders/a-7?by=title&other=1',
    );
  });

  test('has what of the query is written another way as its schema writes it', () => {
    assert.equal(
      where('/api/orders/a-7?by=Title&most=5', { by: 'title', most: '5' }),
      '/api/orders/a-7?by=title&most=5',
    );
    assert.equal(
      where('/api/orders/A-7?by=Title', { by: 'title' }),
      '/api/orders/a-7?by=title',
    );
  });

  test('leaves out what the request left out, whatever its default', () => {
    assert.equal(where('/api/orders/a-7'), null);
    assert.equal(where('/api/orders/A-7'), '/api/orders/a-7');
    assert.equal(
      where('/api/orders/A-7?by=Title', { by: 'title' }),
      '/api/orders/a-7?by=title',
    );
  });
});
