/**
 * The library serves what an endpoint declares and has no opinion of its own: any status with any
 * body, described as declared, and for what it answers by itself the answers it is given.
 */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { z } from 'zod';
import { reply } from '../../src/http/reply.ts';
import type {
  Answers,
  Endpoint,
  JsonSchema,
  Method,
  Reply,
  Routes,
} from '../../src/http/types.ts';
import { answering, server } from '../../src/http/server.ts';
import { wholeNumber } from '../../src/http/wholeNumber.ts';

const amount = z.codec(z.string(), z.bigint(), {
  decode: BigInt,
  encode: String,
});
const price = z
  .object({
    price: amount.describe('How much.'),
    currency: z.literal('EUR').describe('Of what.'),
  })
  .describe('It costs so much.');

const said = z.string().describe('Any text.');
const ids = z.object({ id: z.number().describe('Any.') }).describe('One.');
const ways = z
  .object({ way: z.coerce.number<string>().describe('Which answer.') })
  .describe('What is asked.');
const bad = z.object({ bad: said }).describe('It is bad.');
/** A body, or a part of one. */
const a = z.strictObject({ a: said.optional() }).describe('What it takes.');

/** An endpoint of any kind at all, typed by its own answers. */
const declared = <Declared extends Answers>(
  answers: Declared,
  read: (way: number) => Promise<Reply<Declared>>,
): Endpoint<'GET', object> => ({
  method: 'GET',
  summary: 'Anything',
  params: ways,
  query: z.strictObject({}),
  body: null,
  answers,
  handle: (_, { params }) => read(Number(params.way)),
});

const odd = declared(
  {
    201: ids,
    204: null,
    303: null,
    400: z.array(z.string()).readonly().describe('Why not.'),
    402: price,
    418: said,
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
const serving = (routes: Routes<object, object>) =>
  server({
    info: { title: 'Odd', version: '1', description: '' },
    routes,
    given: { reading: {}, writing: {} },
    mostBytes: 20,
    unreadable: answering({ 400: bad }, () =>
      reply(400, { bad: 'It does not read.' }),
    ),
    tooLarge: answering({ 413: null }, () => reply(413, null)),
    otherType: answering({ 415: null }, () => reply(415, null)),
    otherMethod: answering(
      { 405: z.array(z.string()).readonly() },
      (methods: readonly string[]) => reply(405, methods),
    ),
    unknownPath: answering({ 421: null }, () => reply(421, null)),
    thrown: answering(
      { 500: z.literal('sorry').describe('Nobody knows.') },
      () => reply(500, 'sorry'),
    ),
    headers: ['X-Own'],
    log: {
      debug: () => undefined,
      error: (details) => {
        errors.push(details);
      },
    },
  });
const taken = a.nullable();
/** An endpoint that writes, which gives back the body it took. */
const taking = <Verb extends Exclude<Method, 'GET'>>(
  method: Verb,
  body: JsonSchema | null,
): Endpoint<Verb, object> => ({
  method,
  summary: 'Takes',
  params: z.object({}),
  query: z.strictObject({}),
  body,
  answers: { 200: taken },
  handle: (_, request) =>
    Promise.resolve(reply(200, taken.parse(request.body))),
});

const app = serving({
  '/api/odd/{way}': { GET: odd },
  '/api/taken': {
    POST: taking('POST', a),
    DELETE: taking('DELETE', null),
  },
});
const ask = async (
  path: string,
  request?: RequestInit,
): Promise<[number, string]> => {
  const response = await app.request(path, request);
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
          [method: string]: {
            requestBody?: object;
            responses: Record<
              string,
              { description: string; content?: object }
            >;
          };
        }
      >;
    };
    const responses = paths['/api/odd/{way}']?.get?.responses ?? {};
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
    // What a body may be refused with is said where there is one.
    const { post, delete: remove } = paths['/api/taken'] ?? {};
    assert.deepEqual(Object.keys(post?.responses ?? {}), [
      '200',
      '400',
      '413',
      '415',
      '500',
    ]);
    assert.match(JSON.stringify(post?.requestBody), /"required":true/);
    assert.match(
      JSON.stringify(post?.requestBody),
      /"additionalProperties":false/,
    );
    assert.deepEqual(Object.keys(remove?.responses ?? {}), [
      '200',
      '400',
      '500',
    ]);
    assert.equal(remove?.requestBody, undefined);
  });

  test('a body is JSON its schema reads, and no longer than it may be, said or not', async () => {
    const headers = { 'Content-Type': 'application/json; charset=utf-8' };
    const post = (body: RequestInit['body'] & {}, more: object = {}) =>
      ask('/api/taken', {
        method: 'POST',
        body,
        headers: { ...headers, ...more },
        duplex: 'half',
      });
    const streamed = (...chunks: string[]) =>
      ReadableStream.from(chunks.map((each) => new TextEncoder().encode(each)));
    const unread: [number, string] = [400, '{"bad":"It does not read."}'];
    assert.deepEqual(await post('{"a":"é"}'), [200, '{"a":"é"}']);
    assert.deepEqual(await post(streamed('{"a":', '"b"}')), [200, '{"a":"b"}']);
    assert.deepEqual(await post('{"a":"b","c":"d"}'), unread);
    assert.deepEqual(await post('{"a"'), unread);
    assert.deepEqual(await post(new Uint8Array([0x22, 0xff, 0x22])), unread);
    assert.deepEqual(await post(' '.repeat(18) + '{}'), [200, '{}']);
    const long = ' '.repeat(19);
    assert.deepEqual(await post(`${long}{}`), [413, '']);
    assert.deepEqual(await post(streamed(long, '{}')), [413, '']);
    assert.deepEqual(await post('{}', { 'Content-Length': '21' }), [413, '']);
    for (const type of ['text/plain', 'application/jsonp', ''])
      assert.deepEqual(await post('{}', { 'Content-Type': type }), [415, '']);
  });

  test('a method without a body reads none', async () => {
    const request = { method: 'DELETE', body: 'x'.repeat(50) };
    assert.deepEqual(await ask('/api/taken', request), [200, 'null']);
  });

  test('a method its path does not have is told those it has, and a page of another origin all there are', async () => {
    const other = { method: 'PATCH' };
    assert.deepEqual(await ask('/api/taken', other), [
      405,
      '["POST","DELETE"]',
    ]);
    assert.deepEqual(await ask('/api/odd/1', other), [405, '["GET","HEAD"]']);
    const { headers } = await app.request('/api/taken', { method: 'OPTIONS' });
    const allowed = headers.get('access-control-allow-methods');
    assert.equal(allowed, 'GET,POST,DELETE');
    const said = headers.get('access-control-allow-headers');
    assert.equal(said, 'Content-Type');
  });

  test('a body that drops the fields it does not know is refused as the routes are served', () => {
    const body = (schema: JsonSchema) => () =>
      serving({ '/api/taken': { POST: taking('POST', schema) } });
    const strict = z.strictObject({ type: said }).describe('Strict.');
    const loose = z.object({ b: said }).describe('Loose.');
    for (const drops of [
      z.object({}),
      z.strictObject({ inner: loose }),
      z.array(z.union([strict, loose])),
      loose.nullable(),
    ])
      assert.throws(
        body(drops),
        /^Error: POST \/api\/taken drops the fields of its body/,
      );
    for (const keeps of [
      strict,
      z.strictObject({ properties: strict, type: strict }),
      z.object({}).catchall(z.string()),
      z.record(z.string(), z.number()),
      z.string(),
    ])
      assert.doesNotThrow(body(keeps.describe('What it takes.')));
  });

  const asking = (
    query: Endpoint<'GET', object>['query'],
    params: Endpoint<'GET', object>['params'] = z.object({}),
    path = '/api/asked',
  ) =>
    serving({
      [path]: {
        GET: {
          ...odd,
          params,
          query,
          answers: { 200: z.unknown().describe('What was asked.') as never },
          handle: (_, request) =>
            Promise.resolve(reply(200, request.query as never)),
        },
      },
    });

  test('a query is read by its schema, with its defaults, and nothing else is taken', async () => {
    const day = z.codec(z.iso.date(), z.date(), {
      decode: (text) => new Date(text),
      encode: (date) => date.toISOString().slice(0, 10),
    });
    const asked = asking(
      z
        .strictObject({
          limit: wholeNumber({ min: 0, max: 100 })
            .default(24)
            .describe('Most.'),
          sort: z.enum(['title', 'year']).describe('By.').default('title'),
          since: day.default(new Date('2026-01-01')).describe('From.'),
        })
        .describe('Which of them.'),
    );
    const said = async (search: string) => {
      const response = await asked.request(`/api/asked${search}`);
      return [response.status, await response.json()] as const;
    };
    const left = {
      limit: 24,
      sort: 'title',
      since: '2026-01-01T00:00:00.000Z',
    };
    assert.deepEqual(await said(''), [200, left]);
    assert.deepEqual(await said('?limit=0&sort=year'), [
      200,
      { ...left, limit: 0, sort: 'year' },
    ]);
    for (const search of [
      ...['', '05', '0x10', '1e1', '%205', '-1', '1.5', '101'].map(
        (limit) => `?limit=${limit}`,
      ),
      '?limit=1&limit=2',
      '?limt=5',
    ])
      assert.equal((await said(search))[0], 400, search);

    const described = (await (
      await asked.request('/api/openapi.json')
    ).json()) as {
      paths: Record<
        string,
        { get: { parameters: { required: boolean; schema: object }[] } }
      >;
    };
    assert.deepEqual(
      described.paths['/api/asked']?.get.parameters.map(
        ({ required, schema }) => [required, schema],
      ),
      [
        [
          false,
          {
            type: 'integer',
            minimum: 0,
            maximum: 100,
            default: 24,
            description: 'Most.',
          },
        ],
        [
          false,
          {
            type: 'string',
            enum: ['title', 'year'],
            default: 'title',
            description: 'By.',
          },
        ],
        [
          false,
          {
            type: 'string',
            format: 'date',
            default: '2026-01-01',
            description: 'From.',
          },
        ],
      ],
    );
  });

  test('a query that drops what it does not know is refused as the routes are served', () => {
    assert.throws(
      () => asking(z.object({})),
      /^Error: GET \/api\/asked drops the query parameters it does not know/,
    );
  });

  test('parameters named otherwise than their path has them are refused as the routes are served', () => {
    const none = z.strictObject({});
    const order = z.object({ order: said }).describe('Which order.');
    assert.doesNotThrow(() => asking(none, order, '/api/asked/{order}'));
    for (const [params, path, why] of [
      [
        order,
        '/api/asked/{number}',
        /has the parameters number in its path, and its schema reads order/,
      ],
      [
        order,
        '/api/asked',
        /has the parameters none in its path, and its schema reads order/,
      ],
      [
        z.object({}),
        '/api/asked/{order}',
        /has the parameters order in its path, and its schema reads none/,
      ],
    ] as const)
      assert.throws(() => asking(none, params, path), why);
  });

  test('a schema, or a field in one, without a description is refused as the routes are served', () => {
    const refused = (schema: JsonSchema): string => {
      const posting = { ...taking('POST', schema), answers: { 204: null } };
      try {
        serving({ '/api/taken': { POST: posting } });
      } catch (error) {
        return /^Error: POST \/api\/taken does not say what these are: (.*)\. Give each a/.exec(
          String(error),
        )![1]!;
      }
      return '';
    };
    const unsaid = z.string();
    const mute = z.strictObject({ a: said });
    const node = z
      .strictObject({
        name: unsaid,
        get parts() {
          return z.array(node).describe('Those in it.');
        },
      })
      .describe('A part.');
    for (const [schema, places] of [
      [unsaid, 'body'],
      [unsaid.describe(' '), 'body'],
      [mute, 'body'],
      [z.strictObject({}), 'body'],
      [z.strictObject({ a: unsaid, b: said }).describe('It.'), 'body.a'],
      [z.strictObject({ mute }).describe('It.'), 'body.mute'],
      [z.array(mute).describe('All.'), 'body[]'],
      [z.record(z.string(), mute).describe('By name.'), 'body'],
      [mute.nullable().describe('Or none.'), 'body'],
      [z.union([a, mute]), 'body'],
      [node, 'body.name'],
      // Said of what it is made of, whatever is put around it.
      [said, ''],
      [said.optional(), ''],
      [a.nullable(), ''],
      [z.union([a, a]), ''],
      [
        z.strictObject({ a: said.nullable(), b: a.nullable() }).describe('It.'),
        '',
      ],
      [z.array(z.string()).describe('All.'), ''],
      [
        z.strictObject({ description: said, properties: said }).describe('It.'),
        '',
      ],
    ] as const)
      assert.equal(refused(schema as JsonSchema), places);

    const none = z.strictObject({});
    assert.doesNotThrow(() => asking(none));
    assert.throws(
      () => asking(z.strictObject({ limit: wholeNumber({ min: 1, max: 9 }) })),
      /^Error: GET \/api\/asked does not say what these are: query, query\.limit\. Give/,
    );
    assert.throws(
      () => asking(none, z.object({ order: unsaid }), '/api/asked/{order}'),
      /these are: params, params\.order\./,
    );
    const silent = declared({ 418: unsaid }, () =>
      Promise.resolve(reply(418, '')),
    );
    assert.throws(
      () => serving({ '/api/odd/{way}': { GET: silent } }),
      /these are: 418\./,
    );
  });

  test('a status an endpoint declares and is also answered with instead is refused as the routes are served', () => {
    const also = { 410: null, 418: null };
    assert.throws(
      () => serving({ '/api/odd/{way}': { GET: { ...odd, also } } }),
      /^Error: GET \/api\/odd\/\{way\} declares the status 418/,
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
