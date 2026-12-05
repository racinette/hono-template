/**
 * The server of an API's endpoints under /api/: each request's parameters and body read by their schemas,
 * its answer written by the schema of its status, a GET's with an ETag, all of it described at
 * /api/openapi.json, which Swagger UI shows at /api/docs. Each request is answered under an id, its own
 * `X-Request-Id` or a new one, which the answer has in that header and the log in every line of it, and
 * is logged once it is answered, with its route and how long it took, but for a probe that is answered well. What it must answer by itself it answers as
 * the API says.
 */
import { OpenAPIHono } from '@hono/zod-openapi';
import { swaggerUI } from '@hono/swagger-ui';
import { cors } from 'hono/cors';
import { etag, RETAINED_304_HEADERS } from 'hono/etag';
import { z } from 'zod';
import { PROBES } from '#src/lib/programs/probes.js';
import { underId } from '#src/lib/programs/requestId.js';
import { traceId } from '#src/lib/programs/traced.js';
import { bodyOf } from './body.js';
import { describe } from './describe.js';
import { textOf } from './json.js';
import type {
  Answers,
  AnyEndpoint,
  Asked,
  Method,
  OwnAnswer,
  Reply,
  Routes,
} from './types.js';

/** Declares an answer the server makes by itself: one of the statuses named, with its schema's body. */
export const answering = <const Declared extends Answers, Cause = void>(
  answers: Declared,
  read: (cause: Cause) => Reply<Declared>,
): OwnAnswer<Cause> => ({ answers, read });

export function server<
  Reading extends object,
  Writing extends object,
>(options: {
  readonly info: {
    readonly title: string;
    readonly version: string;
    readonly description: string;
  };
  /** Every endpoint by its path and its method: routes.gen.ts. */
  readonly routes: Routes<Reading, Writing>;
  /** What a GET is given with a request, and what any other method is. */
  readonly given: { readonly reading: Reading; readonly writing: Writing };
  /** The most bytes a body has. */
  readonly mostBytes: number;
  /** To parameters or a body their schemas do not read. */
  readonly unreadable: OwnAnswer<z.ZodError>;
  /** To a body of more bytes. */
  readonly tooLarge: OwnAnswer<void>;
  /** To a body that says it is of another type than JSON, or does not say. */
  readonly otherType: OwnAnswer<void>;
  /** To a method its path does not have, of those it has. */
  readonly otherMethod: OwnAnswer<readonly string[]>;
  /** To a path that is no endpoint's. */
  readonly unknownPath: OwnAnswer<void>;
  /** To anything thrown, which is a mistake of the server's: it is logged, and none of it is sent. */
  readonly thrown: OwnAnswer<void>;
  /** The API's own headers, which a page of another origin may read and a 304 keeps. */
  readonly headers: readonly string[];
  /** Told of each request once it is answered, as a program that measures them would be. */
  readonly answered?: (request: {
    readonly method: string;
    /** The path as its folders write it, `{name}` a parameter; `none` where it is no endpoint's. */
    readonly route: string;
    readonly status: number;
    readonly ms: number;
  }) => void;
  readonly log: {
    readonly info: (details: object, message: string) => void;
    readonly error: (details: object, message: string) => void;
  };
}): OpenAPIHono {
  const { given, log, routes, thrown, unknownPath, unreadable } = options;
  const { mostBytes, otherMethod, otherType, tooLarge } = options;
  const app = new OpenAPIHono({
    defaultHook: (result) =>
      result.success
        ? undefined
        : send(unreadable.answers, unreadable.read(result.error)),
  });

  app.use('/api/*', (c, next) =>
    underId(c.req.header(REQUEST_ID), async (id) => {
      await next();
      c.res.headers.set(REQUEST_ID, id);
    }),
  );
  app.use('/api/*', async (c, next) => {
    const started = performance.now();
    await next();
    const ms = Math.round(performance.now() - started);
    const { method, path } = c.req;
    const { status } = c.res;
    const route = routeOf.get(c.req.raw) ?? 'none';
    // What only says that the API is still there is not worth a line each time.
    if (status >= 400 || !PROBES.includes(path) || traceId() !== undefined)
      log.info({ method, route, path, status, ms }, 'answered');
    options.answered?.({ method, route, status, ms });
  });
  // Any origin may ask, which is right only while no cookie says who does: then a page of any site could
  // ask in the name of whoever looks at it.
  app.use(
    '/api/*',
    cors({
      origin: '*',
      allowMethods: [...new Set(Object.values(routes).flatMap(Object.keys))],
      allowHeaders: ['Content-Type', REQUEST_ID],
      exposeHeaders: [...options.headers, 'ETag', REQUEST_ID],
    }),
  );
  app.use(
    '/api/*',
    etag({
      retainedHeaders: [
        ...RETAINED_304_HEADERS,
        ...options.headers.map((name) => name.toLowerCase()),
      ],
    }),
  );

  const serve = <Given extends object>(
    path: string,
    endpoint: AnyEndpoint<Method, Given>,
    given: Given,
  ) => {
    const { also = {}, method } = endpoint;
    const answers = { ...endpoint.answers, ...also };
    for (const status of Object.keys(also))
      if (status in endpoint.answers)
        throw new Error(
          `${method} ${path} declares the status ${status}, which its API answers with before it.`,
        );
    const described = describe(path, { ...endpoint, answers }, [
      unreadable.answers,
      ...(endpoint.body === null ? [] : [tooLarge.answers, otherType.answers]),
      thrown.answers,
    ]);
    app.openAPIRegistry.registerPath(described);
    // Its body is read here, so what is left to @hono/zod-openapi is the URL.
    const { params, query } = endpoint;
    const read = { ...described, hide: true, request: { params, query } };
    app.openapi(read, async (c) => {
      routeOf.set(c.req.raw, path);
      let body: unknown = null;
      if (endpoint.body !== null) {
        const found = await bodyOf(c.req.raw, mostBytes);
        if (found === 'otherType')
          return send(otherType.answers, otherType.read());
        if (found === 'tooLarge')
          return send(tooLarge.answers, tooLarge.read());
        const { error, data } =
          found === 'noJson'
            ? { error: notJson, data: null }
            : await z.safeParseAsync(endpoint.body, found.json);
        if (error) return send(unreadable.answers, unreadable.read(error));
        body = data;
      }
      const asked = {
        url: new URL(c.req.url),
        headers: c.req.raw.headers,
        path,
        params: c.req.valid('param'),
        query: c.req.valid('query'),
        body,
      };
      // Read by the endpoint's own schemas, so of the types its handler is given, which only it knows.
      const answer = await endpoint.handle(
        given,
        asked as Asked<never, never, never>,
      );
      return send(answers, answer);
    });
  };
  for (const [path, { GET, ...writes }] of Object.entries(routes)) {
    if (GET !== undefined) serve(path, GET, given.reading);
    for (const each of Object.values(writes)) serve(path, each, given.writing);
    const methods = [...(GET ? ['GET', 'HEAD'] : []), ...Object.keys(writes)];
    app.all(path.replaceAll(/\{(\w+)\}/g, ':$1'), (c) => {
      routeOf.set(c.req.raw, path);
      return send(otherMethod.answers, otherMethod.read(methods));
    });
  }
  app.doc31('/api/openapi.json', { openapi: '3.1.0', info: options.info });
  app.get('/api/docs', swaggerUI({ url: '/api/openapi.json' }));

  app.notFound(() => send(unknownPath.answers, unknownPath.read()));
  app.onError((error, c) => {
    log.error({ err: error, path: c.req.path }, 'A request failed.');
    return send(thrown.answers, thrown.read());
  });
  return app;
}

const REQUEST_ID = 'X-Request-Id';

/** The route each request was an endpoint's, by the request. */
const routeOf = new WeakMap<Request, string>();

const notJson = new z.ZodError([
  {
    code: 'custom',
    path: [],
    message: 'The body does not read as JSON.',
    input: null,
  },
]);

function send(answers: Answers, answer: Reply<Answers>): Response {
  const { status, headers } = answer;
  const text = textOf(answers, answer);
  return new Response(text, {
    status,
    headers: {
      ...(text !== null && { 'Content-Type': 'application/json' }),
      ...headers,
    },
  });
}
