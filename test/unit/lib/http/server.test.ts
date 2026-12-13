/**
 * The library serves what an endpoint declares and has no opinion of its own: any status with any
 * body, described as declared, and for what it answers by itself the answers it is given.
 */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { z } from 'zod';
import { methods } from '../../../../src/lib/http/methods.js';
import { events } from '../../../../src/lib/http/events.js';
import { middleware } from '../../../../src/lib/http/middleware.js';
import { streamed, streaming } from '../../../../src/lib/http/streamed.js';
import { reply } from '../../../../src/lib/http/reply.js';
import type {
  Answers,
  Decoded,
  Endpoint,
  JsonSchema,
  Method,
  Next,
  Reply,
  Routes,
} from '../../../../src/lib/http/types.js';
import { answering, server } from '../../../../src/lib/http/server.js';
import { requestId } from '../../../../src/lib/programs/requestId.js';
import { wholeNumber } from '../../../../src/lib/http/wholeNumber.js';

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
): Endpoint<'GET', object> => ({
  method: 'GET',
  summary: 'Anything',
  params: z.object({ way: z.coerce.number<string>() }),
  query: z.strictObject({}),
  body: null,
  answers,
  handle: (_, { params }) => read(Number(params.way)),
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
      case 8:
        return reply(418, requestId() ?? 'none');
      default:
        throw new Error('A secret.');
    }
  },
);

const errors: { readonly err?: unknown }[] = [];
const answered: object[] = [];
const measured: object[] = [];
const serving = <Given extends object = object>(
  routes: Routes<Given>,
  proxies = 0,
  given = {} as Given,
  origins?: readonly string[],
) =>
  server({
    proxies,
    ...(origins && { origins }),
    info: { title: 'Odd', version: '1', description: '' },
    routes,
    given,
    mostBytes: 20,
    unreadable: answering({ 400: z.object({ bad: z.string() }) }, () =>
      reply(400, { bad: 'It does not read.' }),
    ),
    tooLarge: answering({ 413: null }, () => reply(413, null)),
    otherType: answering({ 415: null }, () => reply(415, null)),
    otherMethod: answering(
      { 405: z.array(z.string()).readonly() },
      (methods: readonly string[]) => reply(405, methods),
    ),
    unknownPath: answering({ 421: null }, () => reply(421, null)),
    thrown: answering({ 500: z.literal('sorry') }, () => reply(500, 'sorry')),
    headers: ['X-Own'],
    answered: (request) => {
      measured.push(request);
    },
    log: {
      info: (details) => {
        answered.push(details);
      },
      error: (details) => {
        errors.push(details);
      },
    },
  });
const taken = z.object({ a: z.string().optional() }).nullable();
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

/** What is asked over and over, whether the API can answer: it can, until `down`. */
let down = false;
const status: Endpoint<'GET', object> = {
  method: 'GET',
  summary: 'Says whether it can answer',
  params: z.object({}),
  query: z.strictObject({}),
  body: null,
  answers: { 204: null },
  handle: () =>
    down
      ? Promise.reject(new Error('Away.'))
      : Promise.resolve(reply(204, null)),
};

const app = serving({
  '/api/odd/{way}': { GET: odd },
  '/api/status': { GET: status },
  '/api/taken': {
    POST: taking('POST', z.strictObject({ a: z.string().optional() })),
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
  test('a request is logged once it is answered, and measured, by its route and no parameter of it', async () => {
    answered.length = 0;
    measured.length = 0;
    await ask('/api/odd/1');
    await ask('/api/odd/1', { method: 'POST' });
    await ask('/api/nowhere');
    const expected = [
      { method: 'GET', route: '/api/odd/{way}', status: 204 },
      { method: 'POST', route: '/api/odd/{way}', status: 405 },
      { method: 'GET', route: 'none', status: 421 },
    ];
    assert.partialDeepStrictEqual(measured, expected);
    assert.partialDeepStrictEqual(answered, [
      { ...expected[0], path: '/api/odd/1' },
      { ...expected[1], path: '/api/odd/1' },
      { ...expected[2], path: '/api/nowhere' },
    ]);
    assert.ok(measured.every((each) => 'ms' in each));
  });

  test('a probe that is answered well is measured and not logged, and one that is not is logged', async () => {
    answered.length = 0;
    measured.length = 0;
    await ask('/api/status');
    assert.deepEqual(answered, []);
    assert.partialDeepStrictEqual(measured, [
      { method: 'GET', route: '/api/status', status: 204 },
    ]);
    down = true;
    await ask('/api/status');
    down = false;
    assert.partialDeepStrictEqual(answered, [
      { route: '/api/status', status: 500 },
    ]);
  });

  test('a request is answered under an id, its own or a new one, which its handler has, and an answer of the server’s own too', async () => {
    const withId = (path: string, id?: string) =>
      app.request(
        path,
        id === undefined ? {} : { headers: { 'X-Request-Id': id } },
      );
    const own = await withId('/api/odd/8', 'order-7');
    assert.equal(own.headers.get('x-request-id'), 'order-7');
    assert.equal(await own.text(), '"order-7"');
    for (const given of [undefined, 'not an id']) {
      const made = await withId('/api/odd/8', given);
      const id = made.headers.get('x-request-id');
      assert.match(id ?? '', /^[0-9a-f-]{36}$/);
      assert.equal(await made.text(), JSON.stringify(id));
    }
    const failed = await withId('/api/odd/9', 'order-8');
    assert.equal(failed.status, 500);
    assert.equal(failed.headers.get('x-request-id'), 'order-8');
    const unknown = await withId('/api/nowhere', 'order-9');
    assert.equal(unknown.headers.get('x-request-id'), 'order-9');
    assert.equal(requestId(), undefined);
    errors.length = 0;
  });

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
    assert.equal(said, 'Content-Type,X-Request-Id');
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
          answers: { 200: z.unknown() as never },
          handle: (_, request) => Promise.resolve(reply(200, request.query)),
        },
      },
    });

  test('a query is read by its schema, with its defaults, and nothing else is taken', async () => {
    const day = z.codec(z.iso.date(), z.date(), {
      decode: (text) => new Date(text),
      encode: (date) => date.toISOString().slice(0, 10),
    });
    const asked = asking(
      z.strictObject({
        limit: wholeNumber({ min: 0, max: 100 }).default(24),
        sort: z.enum(['title', 'year']).default('title'),
        since: day.default(new Date('2026-01-01')),
      }),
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
        [false, { type: 'integer', minimum: 0, maximum: 100, default: 24 }],
        [false, { type: 'string', enum: ['title', 'year'], default: 'title' }],
        [false, { type: 'string', format: 'date', default: '2026-01-01' }],
      ],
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

describe('a request to an endpoint behind middlewares', () => {
  const seen: string[] = [];
  const refused = z.object({ why: amount });
  /** Lets on who names themselves, as that one; and says after who was let on. */
  const named = middleware({
    answers: { 401: refused },
    security: { who: { type: 'apiKey', in: 'header', name: 'who' } },
    run: async (
      _: object,
      { headers, params, address },
      next: Next<{ who: string }>,
    ) => {
      const who = headers.get('who');
      seen.push(`named ${params.thing ?? ''} from ${address}`);
      if (who === null) return reply(401, { why: 7n }, { 'X-Own': 'no' });
      const answer = await next({ who });
      seen.push(`named, after a ${String(answer.status)}`);
      return { ...answer, headers: { ...answer.headers, 'X-Who': who } };
    },
  });
  /** Has whoever is let on be another, and what is done be done while it holds something. */
  const held = middleware({
    answers: { 423: null },
    run: async (
      { who }: { readonly who: string },
      _,
      next: Next<{ who: string; held: boolean }>,
    ) => {
      seen.push(`held for ${who}`);
      if (who === 'nobody') return reply(423, null);
      try {
        return await next({ who: who.toUpperCase(), held: true });
      } finally {
        seen.push('let go');
      }
    },
  });
  const { POST, GET } = methods<object>().through(named).through(held);
  const said = { summary: 'Any', description: 'At all' };
  const thing = z.object({ thing: z.string() });
  const app = serving(
    {
      '/api/things/{thing}': {
        POST: POST({
          ...said,
          params: thing,
          body: z.strictObject({ a: z.string() }),
          answers: { 200: z.string() },
          handle: ({ who, held }, { body }) => {
            seen.push('handled');
            return Promise.resolve(
              reply(200, `${who} ${String(held)} ${body.a}`),
            );
          },
        }),
        GET: GET({
          ...said,
          params: thing,
          answers: { 204: null },
          handle: () => {
            throw new Error('A secret.');
          },
        }),
      },
    },
    1,
  );
  const post = async (headers: Record<string, string>, body = '{"a":"b"}') => {
    seen.length = 0;
    const response = await app.request('/api/things/A%20b', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body,
    });
    return [
      response.status,
      await response.text(),
      response.headers.get('X-Who'),
      response.headers.get('Cache-Control'),
    ];
  };

  test('goes through each in its order, to a handler that has what they add, and back through them', async () => {
    assert.deepEqual(await post({ who: 'ann' }), [
      200,
      '"ANN true b"',
      'ann',
      // The library says nothing of how an answer is kept: that is the project's, in a middleware of its own.
      null,
    ]);
    assert.deepEqual(seen, [
      'named A b from unknown',
      'held for ann',
      'handled',
      'let go',
      'named, after a 200',
    ]);
  });

  test('is handled without what a middleware removes of the context, which is not there', async () => {
    const without = middleware({
      answers: {},
      removes: { secret: true },
      run: (
        { secret }: { readonly secret: string },
        _,
        next: Next<{ shown: number }>,
      ) => next({ shown: secret.length }),
    });
    const { GET } = methods<{ secret: string; rest: string }>().through(
      without,
    );
    const app = serving(
      {
        '/api/given': {
          GET: GET({
            ...said,
            answers: { 200: z.array(z.string()) },
            handle: (given) =>
              Promise.resolve(reply(200, Object.keys(given).sort())),
          }),
        },
      },
      0,
      { secret: 'four', rest: 'kept' },
    );
    const response = await app.request('/api/given');
    assert.deepEqual(await response.json(), ['rest', 'shown']);
  });

  test('is answered by a middleware before anything of it is read by a schema', async () => {
    const number = z.object({ thing: z.string().regex(/^\d+$/) });
    const strict = z.strictObject({});
    const behind = serving({
      '/api/numbers/{thing}': {
        GET: GET({
          ...said,
          params: number,
          query: strict,
          answers: { 204: null },
          handle: () => Promise.resolve(reply(204, null)),
        }),
      },
    });
    const statusOf = async (path: string, headers = {}) =>
      (await behind.request(path, { headers })).status;
    assert.equal(await statusOf('/api/numbers/seven?more=1'), 401);
    assert.equal(await statusOf('/api/numbers/seven', { who: 'ann' }), 400);
    assert.equal(await statusOf('/api/numbers/7?more=1', { who: 'ann' }), 400);
    assert.equal(await statusOf('/api/numbers/7', { who: 'ann' }), 204);
  });

  test('is answered by a middleware instead, by the schema of its status, and goes no further, nor is its body read', async () => {
    assert.deepEqual(await post({}, '{"a"'), [401, '{"why":"7"}', null, null]);
    assert.deepEqual(seen, ['named A b from unknown']);
    assert.deepEqual(await post({ who: 'nobody' }), [423, '', 'nobody', null]);
    assert.deepEqual(seen, [
      'named A b from unknown',
      'held for nobody',
      'named, after a 423',
    ]);
  });

  test('has what the server answers of its body come back through them, and what is thrown let go of what was held', async () => {
    assert.deepEqual(await post({ who: 'ann' }, '{"a"'), [
      400,
      '{"bad":"It does not read."}',
      'ann',
      null,
    ]);
    assert.deepEqual(seen.slice(2), ['let go', 'named, after a 400']);
    seen.length = 0;
    const thrown = await app.request('/api/things/a', {
      headers: { who: 'ann' },
    });
    assert.deepEqual([thrown.status, await thrown.text()], [500, '"sorry"']);
    assert.deepEqual(seen, ['named a from unknown', 'held for ann', 'let go']);
  });

  test('is asked from where the nearest proxy says, of as many as are in front', async () => {
    await post({ 'X-Forwarded-For': '6.6.6.6, 10.0.0.1 , 10.0.0.2' });
    assert.equal(seen[0], 'named A b from 10.0.0.2');
    const direct = serving({
      '/api/things/{thing}': {
        GET: GET({
          ...said,
          params: thing,
          answers: { 204: null },
          handle: () => Promise.resolve(reply(204, null)),
        }),
      },
    });
    seen.length = 0;
    await direct.request('/api/things/a', {
      headers: { 'X-Forwarded-For': '6.6.6.6' },
    });
    assert.equal(seen[0], 'named a from unknown');
  });

  test('is described with what its middlewares answer, and how a caller says who they are to them', async () => {
    const response = await app.request('/api/openapi.json');
    const { paths, components } = (await response.json()) as {
      paths: Record<
        string,
        Record<string, { responses: object; security?: object }>
      >;
      components: { securitySchemes?: object };
    };
    const { post } = paths['/api/things/{thing}'] ?? {};
    assert.deepEqual(Object.keys(post?.responses ?? {}), [
      '200',
      '400',
      '401',
      '413',
      '415',
      '423',
      '500',
    ]);
    assert.deepEqual(post?.security, [{ who: [] }]);
    assert.deepEqual(components.securitySchemes, {
      who: { type: 'apiKey', in: 'header', name: 'who' },
    });
    // What is behind none says nothing of it.
    const open = methods<object>().GET({
      ...said,
      answers: { 204: null },
      handle: () => Promise.resolve(reply(204, null)),
    });
    const plain = await serving({ '/api/open': { GET: open } }).request(
      '/api/openapi.json',
    );
    const described = (await plain.json()) as typeof components & {
      paths: typeof paths;
      components?: typeof components;
    };
    assert.ok(!('security' in (described.paths['/api/open']?.get ?? {})));
    assert.equal(described.components?.securitySchemes, undefined);
  });

  test('has its body for a middleware as it arrived, which the endpoint reads after, and the headers a middleware reads in the description', async () => {
    const arrivedAs: (string | null)[] = [];
    const reading = middleware({
      answers: {},
      headers: { 'X-Named': 'What names the request.' },
      run: async (_: object, { body }, next: Next) => {
        const bytes = await body();
        arrivedAs.push(bytes && Buffer.from(bytes).toString());
        return next();
      },
    });
    const { POST: read } = methods<object>().through(reading);
    const taken = z.strictObject({ a: z.string() });
    const app = serving({
      '/api/read': {
        POST: read({
          summary: 'Takes',
          description: 'And gives it back',
          body: taken,
          answers: { 200: taken },
          handle: (_, { body }) => Promise.resolve(reply(200, body)),
        }),
      },
    });
    const sent = (body: string) =>
      app.request('/api/read', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
      });
    const answer = await sent('{ "a": "b" }');
    assert.deepEqual([answer.status, await answer.text()], [200, '{"a":"b"}']);
    // One that is longer than a body may be is none for the middleware, and the server's to refuse.
    assert.equal((await sent(`{"a":"${'b'.repeat(20)}"}`)).status, 413);
    assert.deepEqual(arrivedAs, ['{ "a": "b" }', null]);
    const described = (await (
      await app.request('/api/openapi.json')
    ).json()) as {
      paths: Record<string, Record<string, { parameters?: object[] }>>;
    };
    assert.partialDeepStrictEqual(
      described.paths['/api/read']?.post?.parameters,
      [
        {
          name: 'X-Named',
          in: 'header',
          required: true,
          description: 'What names the request.',
        },
      ],
    );
    const { headers } = await app.request('/api/read', { method: 'OPTIONS' });
    assert.equal(
      headers.get('access-control-allow-headers'),
      'Content-Type,X-Request-Id,X-Named',
    );
  });

  test('has a body that is no JSON as it comes, for its handler alone, of a type its endpoint takes and no more bytes than it may', async () => {
    const before: (Uint8Array | null)[] = [];
    const looking = middleware({
      answers: {},
      run: async (_: object, { body }, next: Next) => {
        before.push(await body());
        return next();
      },
    });
    const { PUT: sending } = methods<object>().through(looking);
    const taken = z.object({ type: z.string(), text: z.string() });
    let read = true;
    const app = serving({
      '/api/file': {
        PUT: sending({
          summary: 'Takes',
          description: 'And says what it took',
          body: streamed({ types: ['text/plain', 'text/csv'], mostBytes: 10 }),
          answers: { 200: taken },
          handle: async (_, { body: { type, stream } }) =>
            reply(200, {
              type,
              text: read ? await new Response(stream).text() : 'unread',
            }),
        }),
      },
    });
    const sent = (
      body: string | ReadableStream<Uint8Array>,
      type = 'text/csv; charset=utf-8',
      length?: number,
    ) =>
      app.request('/api/file', {
        method: 'PUT',
        headers: {
          'Content-Type': type,
          ...(length !== undefined && { 'Content-Length': String(length) }),
        },
        body,
        duplex: 'half',
      });
    const answer = await sent('a,b\n1,2\n');
    assert.deepEqual(
      [answer.status, await answer.json()],
      [200, { type: 'text/csv', text: 'a,b\n1,2\n' }],
    );
    assert.equal((await sent('{}', 'application/json')).status, 415);
    // One that says it is longer is refused before it is read, and one that does not, as it is.
    assert.equal((await sent('eleven bytes', 'text/csv', 12)).status, 413);
    assert.equal((await sent('eleven bytes')).status, 413);
    const unsaid = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(Buffer.from('eleven'));
        controller.enqueue(Buffer.from(' bytes'));
        controller.close();
      },
    });
    assert.equal((await sent(unsaid)).status, 413);
    // What the handler does not read, nobody does: it is refused by the length it says, where it says one.
    read = false;
    assert.equal((await sent('eleven bytes', 'text/plain', 12)).status, 413);
    assert.equal((await sent('ten bytes!', 'text/plain', 10)).status, 200);
    assert.deepEqual([...new Set(before)], [null]);
    const described = (await (
      await app.request('/api/openapi.json')
    ).json()) as {
      paths: Record<string, Record<string, { requestBody?: object }>>;
    };
    assert.deepEqual(described.paths['/api/file']?.put?.requestBody, {
      required: true,
      content: {
        'text/plain': { schema: { type: 'string', format: 'binary' } },
        'text/csv': { schema: { type: 'string', format: 'binary' } },
      },
    });
  });

  test('is answered with a body that is no JSON as it comes, of a type its endpoint declares, with no ETag but its own', async () => {
    let read = 0;
    const bytes = () =>
      new ReadableStream<Uint8Array>(
        {
          pull(controller) {
            read += 1;
            controller.enqueue(Buffer.from('a,b\n'));
            controller.close();
          },
        },
        // Nothing is read of it until somebody asks.
        { highWaterMark: 0 },
      );
    const { GET: plain } = methods<object>();
    const file = (type: 'text/csv' | 'text/plain', tag?: string) =>
      plain({
        summary: 'Gives',
        description: 'A file',
        answers: { 200: streaming(['text/csv']) },
        handle: () =>
          Promise.resolve(
            reply(
              200,
              // A type it does not declare is a mistake of the endpoint's, which no type of its own stops here.
              { type: type as 'text/csv', stream: bytes() },
              tag === undefined ? {} : { ETag: tag },
            ),
          ),
      });
    const app = serving({
      '/api/file': { GET: file('text/csv') },
      '/api/tagged': { GET: file('text/csv', '"one"') },
      '/api/other': { GET: file('text/plain') },
    });
    const answer = await app.request('/api/file');
    assert.deepEqual(
      [
        answer.status,
        answer.headers.get('content-type'),
        answer.headers.get('etag'),
      ],
      [200, 'text/csv', null],
    );
    // Nothing has read it before whoever asked does.
    assert.equal(read, 0);
    assert.equal(await answer.text(), 'a,b\n');
    const tagged = await app.request('/api/tagged');
    assert.equal(tagged.headers.get('etag'), '"one"');
    const same = await app.request('/api/tagged', {
      headers: { 'If-None-Match': '"one"' },
    });
    assert.deepEqual([same.status, await same.text()], [304, '']);
    assert.equal((await app.request('/api/other')).status, 500);
    const described = (await (
      await app.request('/api/openapi.json')
    ).json()) as {
      paths: Record<
        string,
        Record<string, { responses: Record<string, { content?: object }> }>
      >;
    };
    assert.deepEqual(
      described.paths['/api/file']?.get?.responses[200]?.content,
      {
        'text/csv': { schema: { type: 'string', format: 'binary' } },
      },
    );
  });

  test('is answered with events for as long as they are listened to, and told where they are not any more', async () => {
    let gone: AbortSignal | undefined;
    const { GET: plain } = methods<object>();
    const counted = z.object({ count: z.number() }).describe('A count.');
    async function* counting(signal: AbortSignal) {
      yield { data: { count: 1 } };
      yield { data: { count: 2 }, id: 'two' };
      await new Promise((resolve) => {
        signal.addEventListener('abort', resolve);
      });
    }
    const app = serving({
      '/api/counts': {
        GET: plain({
          summary: 'Counts',
          description: 'For ever',
          answers: { 200: events(counted) },
          handle: (_, { signal }) => {
            gone = signal;
            return Promise.resolve(reply(200, counting(signal)));
          },
        }),
      },
    });
    const answer = await app.request('/api/counts');
    assert.deepEqual(
      [
        answer.status,
        answer.headers.get('content-type'),
        answer.headers.get('etag'),
        answer.headers.get('cache-control'),
      ],
      [200, 'text/event-stream', null, null],
    );
    const sent = answer.body as ReadableStream<Uint8Array> | null;
    const reader = (sent ?? new ReadableStream<Uint8Array>()).getReader();
    const text = new TextDecoder();
    let heard = '';
    while (!heard.includes('two'))
      heard += text.decode((await reader.read()).value);
    assert.equal(heard, 'data: {"count":1}\n\nid: two\ndata: {"count":2}\n\n');
    const isGone = () => gone?.aborted;
    assert.equal(isGone(), false);
    await reader.cancel();
    assert.equal(isGone(), true);
    const described = (await (
      await app.request('/api/openapi.json')
    ).json()) as {
      paths: Record<
        string,
        Record<string, { responses: Record<string, { description?: string }> }>
      >;
    };
    assert.equal(
      described.paths['/api/counts']?.get?.responses[200]?.description,
      'Server-sent events, the data of each: A count.',
    );
  });

  test('is of a page of an origin that may ask, which may send what a middleware knows a caller by, and of no other', async () => {
    const { GET: behind } = methods<object>().through(named);
    const app = serving(
      {
        '/api/behind': {
          GET: behind({
            ...said,
            answers: { 204: null },
            handle: () => Promise.resolve(reply(204, null)),
          }),
        },
      },
      0,
      {},
      ['https://app.example.com'],
    );
    const from = async (origin: string) => {
      const { headers } = await app.request('/api/behind', {
        method: 'OPTIONS',
        headers: { Origin: origin },
      });
      return [
        headers.get('access-control-allow-origin'),
        headers.get('access-control-allow-headers'),
      ];
    };
    assert.deepEqual(await from('https://app.example.com'), [
      'https://app.example.com',
      'Content-Type,X-Request-Id,who',
    ]);
    assert.equal((await from('https://other.example.com'))[0], null);
  });

  test('is not served where two middlewares have one name for how a caller says who they are', () => {
    const other = middleware({
      answers: {},
      security: { who: { type: 'http', scheme: 'bearer' } },
      run: (_: object, __, next: Next) => next(),
    });
    const { GET: both } = methods<object>().through(named).through(other);
    assert.throws(
      () =>
        serving({
          '/api/both': {
            GET: both({
              ...said,
              answers: { 204: null },
              handle: () => Promise.resolve(reply(204, null)),
            }),
          },
        }),
      /Two middlewares say how a caller says who they are under the name who/,
    );
  });

  test('reads params and query once before a decoded middleware, rejects invalid ones first, and reuses them for the handler', async () => {
    const events: string[] = [];
    let paramDecodes = 0;
    let queryDecodes = 0;
    const countedId = z.codec(z.string().regex(/^\d+$/), z.number(), {
      decode: (text) => {
        paramDecodes += 1;
        return Number(text);
      },
      encode: String,
    });
    // Where a list was left, as text of its own: `<epoch>.<item>`.
    const cursorSchema = z.codec(
      z.string().regex(/^\d+\.\w+$/),
      z.object({ epoch: z.number(), item: z.string() }),
      {
        decode: (text) => {
          const [epoch, item = ''] = text.split('.');
          return { epoch: Number(epoch), item };
        },
        encode: ({ epoch, item }) => `${String(epoch)}.${item}`,
      },
    );
    const countedCursor = z.codec(
      z.string(),
      z.object({ epoch: z.number(), item: z.string() }),
      {
        decode: (text, context) => {
          queryDecodes += 1;
          const parsed = cursorSchema.safeParse(text);
          if (!parsed.success) {
            for (const issue of parsed.error.issues)
              context.issues.push({
                code: 'custom',
                message: issue.message,
                input: text,
              });
            return z.NEVER;
          }
          return parsed.data;
        },
        encode: (value) => cursorSchema.encode(value),
      },
    );

    const gate = middleware({
      answers: { 401: z.object({ error: z.literal('denied') }) },
      run: (_: object, { headers }, next: Next) => {
        events.push('gate');
        return headers.get('ok') === 'yes'
          ? next()
          : Promise.resolve(reply(401, { error: 'denied' as const }));
      },
    });
    const freshEpoch = middleware({
      decoded: true,
      answers: { 410: z.object({ error: z.literal('stale') }) },
      run: (
        _: object,
        {
          params,
          query,
        }: Decoded<
          { readonly id: number },
          { readonly after?: { readonly epoch: number } }
        >,
        next: Next<{ readonly checkedId: number }>,
      ) => {
        events.push(`fresh:${params.id}:${query.after?.epoch ?? 'none'}`);
        return query.after !== undefined && query.after.epoch < 2
          ? Promise.resolve(reply(410, { error: 'stale' as const }))
          : next({ checkedId: params.id });
      },
    });
    const secondDecoded = middleware({
      decoded: true,
      answers: {},
      run: (
        _: object,
        { params }: Decoded<{ readonly id: number }>,
        next: Next,
      ) => {
        events.push(`second:${params.id}`);
        return next();
      },
    });
    const { GET: guarded } = methods<object>()
      .through(gate)
      .through(freshEpoch)
      .through(secondDecoded);
    const app = serving({
      '/api/items/{id}': {
        GET: guarded({
          ...said,
          params: z.object({ id: countedId }),
          query: z.strictObject({ after: countedCursor.optional() }),
          answers: { 200: z.string() },
          handle: ({ checkedId }, { params, query }) => {
            events.push(`handle:${params.id}:${query.after?.item ?? 'first'}`);
            return Promise.resolve(
              reply(200, `${checkedId}:${query.after?.item ?? 'first'}`),
            );
          },
        }),
      },
    });

    // Pre-validation middleware refuses before any schema runs.
    const denied = await app.request('/api/items/bad?after=bad');
    assert.deepEqual(
      [denied.status, paramDecodes, queryDecodes, events],
      [401, 0, 0, ['gate']],
    );

    // Invalid params/query are rejected with 400 before the decoded middleware runs.
    events.length = 0;
    const badParam = await app.request('/api/items/notanumber', {
      headers: { ok: 'yes' },
    });
    assert.deepEqual([badParam.status, events], [400, ['gate']]);

    events.length = 0;
    const badQuery = await app.request('/api/items/5?after=!!!', {
      headers: { ok: 'yes' },
    });
    assert.deepEqual([badQuery.status, events], [400, ['gate']]);

    // Stale cursor is answered 410 by the decoded middleware; schemas decoded once.
    events.length = 0;
    paramDecodes = 0;
    queryDecodes = 0;
    const staleCursor = cursorSchema.encode({ epoch: 1, item: 'a' });
    const stale = await app.request(`/api/items/5?after=${staleCursor}`, {
      headers: { ok: 'yes' },
    });
    assert.deepEqual(
      [stale.status, await stale.json(), paramDecodes, queryDecodes, events],
      [410, { error: 'stale' }, 1, 1, ['gate', 'fresh:5:1']],
    );

    // Valid request passes through both decoded middlewares and handler with only one decode each.
    events.length = 0;
    paramDecodes = 0;
    queryDecodes = 0;
    const freshCursor = cursorSchema.encode({ epoch: 2, item: 'b' });
    const ok = await app.request(`/api/items/5?after=${freshCursor}`, {
      headers: { ok: 'yes' },
    });
    assert.deepEqual(
      [ok.status, await ok.json(), paramDecodes, queryDecodes, events],
      [200, '5:b', 1, 1, ['gate', 'fresh:5:2', 'second:5', 'handle:5:b']],
    );
  });
});
