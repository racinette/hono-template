/**
 * The server of an API's endpoints under /api/: each request's parameters read by their schemas, its
 * answer written by the schema of its status and sent with an ETag, all of it described at
 * /api/openapi.json, which Swagger UI shows at /api/docs. What it must answer by itself it answers as
 * the API says.
 */
import { OpenAPIHono } from '@hono/zod-openapi';
import { swaggerUI } from '@hono/swagger-ui';
import { cors } from 'hono/cors';
import { etag, RETAINED_304_HEADERS } from 'hono/etag';
import { z } from 'zod';
import { describe } from './describe.ts';
import type { Answers, Endpoint, Reply } from './endpoint.ts';

/** An answer the server makes by itself, to what it is made of: declared as an endpoint's are. */
export type OwnAnswer<Cause> = {
  readonly answers: Answers;
  readonly read: (cause: Cause) => Reply<Answers>;
};

/** Declares such an answer: one of the statuses named, with its schema's body. */
export const answering = <const Declared extends Answers, Cause = void>(
  answers: Declared,
  read: (cause: Cause) => Reply<Declared>,
): OwnAnswer<Cause> => ({ answers, read });

export function server<Given extends object>(options: {
  readonly info: {
    readonly title: string;
    readonly version: string;
    readonly description: string;
  };
  /** Every endpoint by its path: routes.gen.ts. */
  readonly routes: Readonly<Record<string, Endpoint<Given>>>;
  /** What each endpoint's `read` is given with a request. */
  readonly given: Given;
  /** To parameters their schemas do not read. */
  readonly unreadable: OwnAnswer<z.ZodError>;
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
  // Any origin may read it: a site's development server beside a local one, or a mirror of the site.
  app.use(
    '/api/*',
    cors({
      origin: '*',
      allowMethods: ['GET'],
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

  for (const [path, endpoint] of Object.entries(routes)) {
    const { also = {} } = endpoint;
    const answers = { ...endpoint.answers, ...also };
    for (const status of Object.keys(also))
      if (status in endpoint.answers)
        throw new Error(
          `${path} declares the status ${status}, which its API answers with before it is read.`,
        );
    app.openapi(
      describe(path, { ...endpoint, answers }, [
        unreadable.answers,
        thrown.answers,
      ]),
      async (c) => {
        const params = c.req.valid('param');
        const query = c.req.valid('query');
        const url = new URL(c.req.url);
        const answer = await endpoint.read({
          ...given,
          url,
          path,
          params,
          query,
        });
        return send(answers, answer);
      },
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

/** Sends an answer, its body written by the schema its status is declared with. */
function send(
  answers: Answers,
  { status, body, headers }: Reply<Answers>,
): Response {
  const schema = answers[status];
  if (schema === undefined)
    throw new Error(`The status ${String(status)} is not declared.`);
  return schema === null
    ? new Response(null, { status, headers })
    : new Response(JSON.stringify(z.encode(schema, body)), {
        status,
        headers: { 'Content-Type': 'application/json', ...headers },
      });
}
