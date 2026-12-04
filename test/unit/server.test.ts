/**
 * The library serves what an endpoint declares and has no opinion of its own: any status with any
 * body, described as declared, and for what it answers by itself the answers it is given.
 */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { z } from 'zod';
import { reply } from '../../src/http/endpoint.ts';
import type { Answers, Endpoint, Reply } from '../../src/http/endpoint.ts';
import { answering, server } from '../../src/http/server.ts';

const amount = z.codec(z.string(), z.bigint(), {
  decode: BigInt,
  encode: String,
});
const price = z
  .object({ price: amount, currency: z.literal('EUR') })
  .describe('It costs so much.');

/** An endpoint of any kind at all, typed by its own answers. */
const declared = <Declared extends Answers>(
  answers: Declared,
  read: (way: number) => Promise<Reply<Declared>>,
): Endpoint<object> => ({
  summary: 'Anything',
  params: z.object({ way: z.coerce.number<string>() }),
  query: z.object({}),
  answers,
  read: ({ params }) => read(Number(params.way)),
});

const odd = declared(
  {
    201: z.object({ id: z.number() }),
    204: null,
    303: null,
    400: z.array(z.string()).readonly(),
    402: price,
    418: z.string(),
  },
  async (way) => {
    switch (way) {
      case 0:
        return reply(201, { id: 7 });
      case 1:
        return reply(204, null);
      case 2:
        return reply(303, null, { Location: '/elsewhere' });
      case 3:
        return reply(402, { price: 5n, currency: 'EUR' }, { 'X-Own': 'yes' });
      case 4:
        return reply(400, ['a', 'b']);
      case 5:
        return reply(418, 'teapot');
      default:
        throw new Error('A secret.');
    }
  },
);

const errors: { readonly err?: unknown }[] = [];
const serving = (routes: Readonly<Record<string, Endpoint<object>>>) =>
  server({
    info: { title: 'Odd', version: '1', description: '' },
    routes,
    given: {},
    unreadable: answering({ 400: z.object({ bad: z.string() }) }, () =>
      reply(400, { bad: 'It does not read.' }),
    ),
    unknownPath: answering({ 421: null }, () => reply(421, null)),
    thrown: answering({ 500: z.literal('sorry') }, () => reply(500, 'sorry')),
    headers: ['X-Own'],
    log: {
      debug: () => undefined,
      error: (details) => {
        errors.push(details);
      },
    },
  });
const app = serving({ '/api/odd/{way}': odd });
const ask = async (path: string): Promise<[number, string]> => {
  const response = await app.request(path);
  return [response.status, await response.text()];
};

describe('the library', () => {
  test('any status is answered with, its body written by its schema, its headers as given', async () => {
    assert.deepEqual(await ask('/api/odd/0'), [201, '{"id":7}']);
    assert.deepEqual(await ask('/api/odd/1'), [204, '']);
    assert.deepEqual(await ask('/api/odd/2'), [303, '']);
    assert.deepEqual(await ask('/api/odd/3'), [
      402,
      '{"price":"5","currency":"EUR"}',
    ]);
    assert.deepEqual(await ask('/api/odd/4'), [400, '["a","b"]']);
    assert.deepEqual(await ask('/api/odd/5'), [418, '"teapot"']);
    const { headers } = await app.request('/api/odd/2');
    assert.equal(headers.get('location'), '/elsewhere');
    assert.equal(headers.get('cache-control'), null);
  });

  test('what it answers by itself is the API’s to say; a throw is logged and none of it sent', async () => {
    assert.deepEqual(await ask('/api/odd/x'), [
      400,
      '{"bad":"It does not read."}',
    ]);
    assert.deepEqual(await ask('/api/nothing'), [421, '']);
    assert.equal(errors.length, 0);
    assert.deepEqual(await ask('/api/odd/6'), [500, '"sorry"']);
    assert.equal(errors.length, 1, 'logged');
    assert.match(String(errors[0]?.err), /A secret/);
  });

  test('the description lists what is declared, with both schemas where the server shares a status', async () => {
    const [, text] = await ask('/api/openapi.json');
    const { paths } = JSON.parse(text) as {
      paths: Record<
        string,
        {
          get: {
            responses: Record<
              string,
              { description: string; content?: object }
            >;
          };
        }
      >;
    };
    const responses = paths['/api/odd/{way}']?.get.responses ?? {};
    assert.deepEqual(Object.keys(responses), [
      '201',
      '204',
      '303',
      '400',
      '402',
      '418',
      '500',
    ]);
    assert.deepEqual(responses['204'], { description: 'No Content' });
    assert.equal(responses['402']?.description, 'It costs so much.');
    const shared = JSON.stringify(responses['400']?.content);
    assert.match(shared, /anyOf/);
    assert.match(shared, /"bad"/);
    assert.match(shared, /"array"/);
  });

  test('a status an endpoint declares and is also answered with instead is refused as the routes are served', () => {
    const also = { 410: null, 418: null };
    assert.throws(
      () => serving({ '/api/odd/{way}': { ...odd, also } }),
      /^Error: \/api\/odd\/\{way\} declares the status 418/,
    );
  });

  test('an answer not declared, or not its schema’s, does not compile', () => {
    const answers = { 200: z.string(), 204: null, 402: price };
    // @ts-expect-error -- 404 is not declared.
    declared(answers, () => Promise.resolve(reply(404, null)));
    // @ts-expect-error -- The body of a 200 is text.
    declared(answers, () => Promise.resolve(reply(200, 5)));
    // @ts-expect-error -- A 200 has a body.
    declared(answers, () => Promise.resolve(reply(200, null)));
    // @ts-expect-error -- A price is no text.
    declared(answers, () => Promise.resolve(reply(402, 'five')));
    // @ts-expect-error -- A bigint is no JSON.
    declared({ 200: z.bigint() }, () => Promise.resolve(reply(200, 5n)));
  });
});
