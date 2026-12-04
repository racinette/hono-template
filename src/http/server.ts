/**
 * The server of an API's endpoints under /api/: each request's parameters and body read by their schemas,
 * its answer written by the schema of its status, a GET's with an ETag, all of it described at
 * /api/openapi.json, which Swagger UI shows at /api/docs. What it must answer by itself it answers as
 * the API says.
 */
import { OpenAPIHono } from '@hono/zod-openapi';
import { swaggerUI } from '@hono/swagger-ui';
import { cors } from 'hono/cors';
import { etag, RETAINED_304_HEADERS } from 'hono/etag';
import { z } from 'zod';
import { bodyOf, dropsFields } from './body.ts';
import { describe } from './describe.ts';
import { textOf } from './json.ts';
import type {
  Answers,
  Endpoint,
  Method,
  OwnAnswer,
  Reply,
  Routes,
} from './types.ts';
import { undescribed } from './undescribed.ts';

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
  readonly log: {
    readonly debug: (details: object, message: string) => void;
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

  app.use('/api/*', async (c, next) => {
    const started = performance.now();
    await next();
    const ms = Math.round(performance.now() - started);
    const { method, path } = c.req;
    log.debug({ method, path, status: c.res.status, ms }, 'answered');
  });
  // Any origin may ask, which is right only while no cookie says who does: then a page of any site could
  // ask in the name of whoever looks at it.
  app.use(
    '/api/*',
    cors({
      origin: '*',
      allowMethods: [...new Set(Object.values(routes).flatMap(Object.keys))],
      allowHeaders: ['Content-Type'],
      exposeHeaders: [...options.headers, 'ETag'],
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
    endpoint: Endpoint<Method, Given>,
    given: Given,
  ) => {
    const { also = {}, method } = endpoint;
    const answers = { ...endpoint.answers, ...also };
    for (const status of Object.keys(also))
      if (status in endpoint.answers)
        throw new Error(
          `${method} ${path} declares the status ${status}, which its API answers with before it.`,
        );
    const named = [...path.matchAll(/\{(\w+)\}/g)].map(([, name]) => name);
    const declared = Object.keys(endpoint.params.shape);
    if (named.toSorted().join() !== declared.toSorted().join())
      throw new Error(
        `${method} ${path} has the parameters ${named.join(', ') || 'none'} in its path, and its schema reads ${declared.join(', ') || 'none'}: name them alike.`,
      );
    if (dropsFields(endpoint.query))
      throw new Error(
        `${method} ${path} drops the query parameters it does not know, so a misspelt one is lost: make its query with z.strictObject.`,
      );
    if (endpoint.body !== null && dropsFields(endpoint.body))
      throw new Error(
        `${method} ${path} drops the fields of its body it does not know, so a misspelt one is lost: make each object of it with z.strictObject.`,
      );
    const byServer = [
      unreadable.answers,
      ...(endpoint.body === null ? [] : [tooLarge.answers, otherType.answers]),
      thrown.answers,
    ];
    const unsaid = unsaidOf(endpoint, [answers, ...byServer]);
    if (unsaid.length > 0)
      throw new Error(
        `${method} ${path} does not say what these are: ${unsaid.join(', ')}. Give each a .describe('...').`,
      );
    const described = describe(path, { ...endpoint, answers }, byServer);
    app.openAPIRegistry.registerPath(described);
    // Its body is read here, so what is left to @hono/zod-openapi is the URL.
    const { params, query } = endpoint;
    const read = { ...described, hide: true, request: { params, query } };
    app.openapi(read, async (c) => {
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
      const answer = await endpoint.handle(given, {
        url: new URL(c.req.url),
        headers: c.req.raw.headers,
        path,
        params: c.req.valid('param'),
        query: c.req.valid('query'),
        body,
      });
      return send(answers, answer);
    });
  };
  for (const [path, { GET, ...writes }] of Object.entries(routes)) {
    if (GET !== undefined) serve(path, GET, given.reading);
    for (const each of Object.values(writes)) serve(path, each, given.writing);
    const methods = [...(GET ? ['GET', 'HEAD'] : []), ...Object.keys(writes)];
    app.all(path.replaceAll(/\{(\w+)\}/g, ':$1'), () =>
      send(otherMethod.answers, otherMethod.read(methods)),
    );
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

/** What of all an endpoint takes and is answered with has no description. One that takes no parameters has none to describe. */
function unsaidOf<Given>(
  { body, params, query }: Endpoint<Method, Given>,
  answers: readonly Answers[],
): readonly string[] {
  const taken = Object.entries({ params, query }).flatMap(([name, schema]) =>
    Object.keys(schema.shape).length === 0 ? [] : undescribed(schema, name),
  );
  const answered = answers
    .flatMap(Object.entries<Answers[number]>)
    .flatMap(([status, schema]) =>
      schema === null ? [] : undescribed(schema, status),
    );
  return [
    ...taken,
    ...(body === null ? [] : undescribed(body, 'body')),
    ...answered,
  ];
}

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
