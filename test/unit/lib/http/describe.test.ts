import assert from 'node:assert/strict';
import { describe as group, test } from 'node:test';
import { z } from 'zod';
import { describe } from '../../../../src/lib/http/describe.js';
import { reply } from '../../../../src/lib/http/reply.js';
import type { Endpoint } from '../../../../src/lib/http/types.js';

const order = z
  .object({ number: z.number() })
  .meta({ description: 'The order.' });
const refused = z.object({ error: z.literal('noSuchOrder') });
const unreadable = z.object({ error: z.literal('badRequest') });
/** A number of a query as it is held, which a caller writes as text. */
const after = z.codec(z.string(), z.bigint(), {
  decode: BigInt,
  encode: String,
});

const endpoint = <Verb extends 'GET' | 'PUT'>(
  method: Verb,
): Endpoint<Verb, object> => ({
  method,
  summary: 'Gives an order',
  description: 'By its number.',
  params: z.object({ order: z.string() }),
  query: z.strictObject({
    after: after.default(10n),
    most: z.string().default('20'),
    by: z.string().optional(),
  }),
  body: method === 'GET' ? null : z.strictObject({ note: z.string() }),
  answers: { 200: order, 204: null, 400: refused },
  handle: () => Promise.resolve(reply(204, null)),
});

const described = describe('/api/orders/{order}', endpoint('GET'), [
  { 400: unreadable },
  { 500: null },
]);

group('an endpoint as the description has it', () => {
  test('is under its path and its method, grouped by the first folder under api/', () => {
    assert.partialDeepStrictEqual(described, {
      method: 'get',
      path: '/api/orders/{order}',
      tags: ['Orders'],
      summary: 'Gives an order',
      description: 'By its number.',
    });
    const short = { ...endpoint('GET'), description: '' };
    assert.ok(!('description' in describe('/api/orders/{order}', short, [])));
  });

  test('has every status it declares and every one the server answers it with', () => {
    assert.deepEqual(Object.keys(described.responses), [
      '200',
      '204',
      '400',
      '500',
    ]);
    // What a schema says of itself, or else the name of the status.
    assert.equal(described.responses[200]?.description, 'The order.');
    assert.deepEqual(described.responses[204], { description: 'No Content' });
    assert.deepEqual(described.responses[500], {
      description: 'Internal Server Error',
    });
  });

  test('has both schemas of a status the endpoint and the server share', () => {
    const shared = described.responses[400];
    assert.ok(shared && 'content' in shared);
    const { schema } = shared.content['application/json'] ?? {};
    assert.ok(schema instanceof z.ZodUnion);
    assert.deepEqual(schema.options, [refused, unreadable]);
    assert.equal(
      described.responses[200] && 'content' in described.responses[200]
        ? described.responses[200].content['application/json']?.schema
        : undefined,
      order,
    );
  });

  test('has a default of the query as a caller writes it', () => {
    const { query } = described.request;
    assert.ok(query instanceof z.ZodObject);
    const said = (name: string) =>
      z.globalRegistry.get(query.shape[name] as z.ZodType)?.default;
    assert.deepEqual(
      [said('after'), said('most'), said('by')],
      ['10', '20', undefined],
    );
  });

  test('has a body where the endpoint has one, and none where it has none', () => {
    assert.ok(!('body' in described.request));
    const { request } = describe('/api/orders/{order}', endpoint('PUT'), []);
    assert.ok('body' in request);
    assert.equal(request.body.required, true);
  });
});
