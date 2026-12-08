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
import { bodyOf, bytesOf } from './body.js';
import { isEvents, sending } from './events.js';
import { bounded, isStreamed, isStreaming } from './streamed.js';
import { describe } from './describe.js';
import { textOf } from './json.js';
import type {
  Answers,
  AnyEndpoint,
  Arrived,
  Asked,
  Decoded,
  Method,
  OwnAnswer,
  Reply,
  Routes,
  Scheme,
  Event,
  Sent,
  Stream,
} from './types.js';

/** Declares an answer the server makes by itself: one of the statuses named, with its schema's body. */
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
  /** Every endpoint by its path and its method: routes.gen.ts. */
  readonly routes: Routes<Given>;
  /** What each handler is given with a request, before what its middlewares add and take. */
  readonly given: Given;
  /** The most bytes a body has. */
  readonly mostBytes: number;
  /** To parameters or a body their schemas do not read. */
  readonly unreadable: OwnAnswer<z.ZodError>;
  /** To a body of more bytes than it may have, which is so many. */
  readonly tooLarge: OwnAnswer<number>;
  /** To a body that says it is of another type than its endpoint takes, which are these, or does not say. */
  readonly otherType: OwnAnswer<readonly string[]>;
  /** To a method its path does not have, of those it has. */
  readonly otherMethod: OwnAnswer<readonly string[]>;
  /** To a path that is no endpoint's. */
  readonly unknownPath: OwnAnswer<void>;
  /** To anything thrown, which is a mistake of the server's: it is logged, and none of it is sent. */
  readonly thrown: OwnAnswer<void>;
  /**
   * How many proxies are in front, each of which says in `X-Forwarded-For` where it was asked from: 0 where
   * the API is asked directly, which is so where this is left out.
   */
  readonly proxies?: number;
  /**
   * The origins whose pages may ask the API, or `*` for those of any, which is so where this is left out: right
   * only while no cookie says who asks, as a page of any site could then ask in the name of whoever looks at it.
   */
  readonly origins?: '*' | readonly string[];
  /**
   * Says when the program is stopping: an answer that goes on, as events do, ends then, so that whoever
   * listens does not hold the program up.
   */
  readonly stopped?: AbortSignal;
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
  const app = new OpenAPIHono();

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
  const endpoints = Object.values(routes).flatMap(
    (verbs) => Object.values(verbs) as AnyEndpoint<Method, Given>[],
  );
  // The headers the middlewares read, a caller's key among them: a page of another origin may send them.
  const saying = endpoints
    .flatMap(({ through = [] }) => through)
    .flatMap(({ security = {}, headers = {} }) => [
      ...Object.values(security).flatMap((scheme) =>
        scheme.type === 'http'
          ? ['Authorization']
          : scheme.in === 'header'
            ? [scheme.name]
            : [],
      ),
      ...Object.keys(headers),
    ]);
  const { origins = '*' } = options;
  app.use(
    '/api/*',
    cors({
      origin: origins === '*' ? '*' : [...origins],
      allowMethods: [...new Set(Object.values(routes).flatMap(Object.keys))],
      allowHeaders: [...new Set(['Content-Type', REQUEST_ID, ...saying])],
      exposeHeaders: [...options.headers, 'ETag', REQUEST_ID],
    }),
  );
  const tagged = etag({
    retainedHeaders: [
      ...RETAINED_304_HEADERS,
      ...options.headers.map((name) => name.toLowerCase()),
    ],
  });
  // An answer that is sent as it comes has no ETag but its handler's: to make one, all of it would be read first.
  app.use('/api/*', async (c, next) => {
    await next();
    const { body, headers } = c.res;
    if (body === null || !streams.has(body) || headers.has('ETag'))
      await tagged(c as Parameters<typeof tagged>[0], () => Promise.resolve());
  });

  /** How a caller says who they are, by the name each middleware gave it. */
  const schemes = new Map<string, Scheme>();
  const serve = (path: string, endpoint: AnyEndpoint<Method, Given>) => {
    const { also = {}, method } = endpoint;
    const answers = { ...endpoint.answers, ...also };
    for (const status of Object.keys(also))
      if (status in endpoint.answers)
        throw new Error(
          `${method} ${path} declares the status ${status}, which a middleware it is behind, or every endpoint of its method, answers with.`,
        );
    const described = describe(path, { ...endpoint, answers }, [
      unreadable.answers,
      ...(endpoint.body === null ? [] : [tooLarge.answers, otherType.answers]),
      thrown.answers,
    ]);
    app.openAPIRegistry.registerPath(described);
    for (const { security = {} } of endpoint.through ?? [])
      for (const [name, scheme] of Object.entries(security)) {
        if (!schemes.has(name))
          app.openAPIRegistry.registerComponent(
            'securitySchemes',
            name,
            scheme,
          );
        else if (schemes.get(name) !== scheme)
          throw new Error(
            `Two middlewares say how a caller says who they are under the name ${name}: give each its own.`,
          );
        schemes.set(name, scheme);
      }
    // The request is read here, behind the middlewares, so that one of them answers before anything of it
    // is: who may not ask is not told what of the request does not read.
    const { through = [] } = endpoint;
    app.on(method, path.replaceAll(/\{(\w+)\}/g, ':$1'), async (c) => {
      const request = c.req.raw;
      routeOf.set(request, path);
      const url = new URL(c.req.url);
      const { headers } = request;
      // Nobody waits for the answer any more where whoever asked has gone, or reads no more of one that goes on.
      const gone = new AbortController();
      const stop = () => {
        gone.abort();
      };
      request.signal.addEventListener('abort', stop, { once: true });
      type ParsedUrl =
        | {
            readonly ok: true;
            readonly params: unknown;
            readonly query: unknown;
          }
        | { readonly ok: false; readonly sent: Sent };
      let parsedUrl: Promise<ParsedUrl> | undefined;
      /** Reads the path and query parameters by the endpoint's schemas once, reused by middlewares and the handler. */
      const readUrl = (): Promise<ParsedUrl> => {
        parsedUrl ??= (async (): Promise<ParsedUrl> => {
          const params = await z.safeParseAsync(endpoint.params, c.req.param());
          if (params.error)
            return {
              ok: false,
              sent: sentOf(unreadable.answers, unreadable.read(params.error)),
            };
          const query = await z.safeParseAsync(endpoint.query, queryOf(url));
          if (query.error)
            return {
              ok: false,
              sent: sentOf(unreadable.answers, unreadable.read(query.error)),
            };
          return { ok: true, params: params.data, query: query.data };
        })();
        return parsedUrl;
      };
      /** The endpoint itself, behind its middlewares: the request read, the handler's answer written. */
      const handled = async (context: object): Promise<Sent> => {
        const read = await readUrl();
        if (!read.ok) return read.sent;
        let body: unknown = null;
        if (isStreamed(endpoint.body)) {
          // Bytes as they come, which no schema reads: the handler has them, and no more than it may.
          const { types, mostBytes: most } = endpoint.body;
          const [said = ''] = (headers.get('content-type') ?? '').split(';');
          const type = said.trim().toLowerCase();
          if (!types.includes(type))
            return sentOf(otherType.answers, otherType.read(types));
          const large = sentOf(tooLarge.answers, tooLarge.read(most));
          if (Number(headers.get('content-length')) > most) return large;
          const { stream, exceeded } = bounded(request.body, most);
          const asked = {
            url,
            headers,
            path,
            params: read.params,
            body: { type, stream },
            signal: gone.signal,
          };
          try {
            const answer = await endpoint.handle(
              context as never,
              { ...asked, query: read.query } as Asked<never, never, never>,
            );
            return exceeded()
              ? large
              : sentOf(answers, answer, stop, options.stopped);
          } catch (error) {
            if (exceeded()) return large;
            throw error;
          }
        }
        if (endpoint.body !== null) {
          const found = await bodyOf(request, mostBytes);
          if (found === 'otherType')
            return sentOf(
              otherType.answers,
              otherType.read(['application/json']),
            );
          if (found === 'tooLarge')
            return sentOf(tooLarge.answers, tooLarge.read(mostBytes));
          const { error, data } =
            found === 'noJson'
              ? { error: notJson, data: null }
              : await z.safeParseAsync(endpoint.body, found.json);
          if (error) return sentOf(unreadable.answers, unreadable.read(error));
          body = data;
        }
        const asked = {
          url,
          headers,
          path,
          params: read.params,
          query: read.query,
          body,
          signal: gone.signal,
        };
        // Read by the endpoint's own schemas and given what its own middlewares add, so of the types its
        // handler is given, which only it knows.
        const answer = await endpoint.handle(
          context as never,
          asked as Asked<never, never, never>,
        );
        return sentOf(answers, answer, stop, options.stopped);
      };
      const arrived: Arrived = {
        method,
        url,
        headers,
        path,
        params: c.req.param(),
        address: addressOf(c, options.proxies ?? 0),
        body: async () => {
          if (isStreamed(endpoint.body)) return null;
          const bytes = await bytesOf(request, mostBytes);
          return bytes === 'tooLarge' ? null : bytes;
        },
      };
      // Each middleware around what comes after it, the endpoint innermost.
      const run = through.reduceRight<(context: object) => Promise<Sent>>(
        (next, each) => async (context) => {
          let givenRequest: Arrived | Decoded<unknown, unknown> = arrived;
          if (each.decoded) {
            const read = await readUrl();
            if (!read.ok) return read.sent;
            givenRequest = {
              ...arrived,
              params: read.params,
              query: read.query,
            };
          }
          const kept = Object.fromEntries(
            Object.entries(context).filter(
              ([name]) => !(name in (each.removes ?? {})),
            ),
          );
          const answer = await each.run(
            context as never,
            givenRequest as never,
            (adds) => next({ ...kept, ...adds }),
          );
          return 'text' in answer ? answer : sentOf(each.answers, answer);
        },
        handled,
      );
      const sent = await run(given);
      return new Response(sent.stream ?? sent.text, sent);
    });
  };
  for (const [path, { GET, ...others }] of Object.entries(routes)) {
    for (const each of [GET, ...Object.values(others)])
      if (each !== undefined) serve(path, each);
    const methods = [...(GET ? ['GET', 'HEAD'] : []), ...Object.keys(others)];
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

/** What a URL asks, by name: a name it has twice is a list, which no schema of a URL reads. */
function queryOf(url: URL): { readonly [name: string]: string | string[] } {
  return Object.fromEntries(
    [...new Set(url.searchParams.keys())].map((name) => {
      const all = url.searchParams.getAll(name);
      return [name, all.length === 1 ? (all[0] ?? '') : all];
    }),
  );
}

/** An answer as it is sent: its body written by the schema of its status, which is one of those declared. */
function sentOf(
  answers: Answers,
  answer: Reply<Answers>,
  /** Told where nobody reads an answer that goes on any more. */
  stop: () => void = () => undefined,
  /** Says when the program is stopping, which ends an answer that goes on. */
  stopped?: AbortSignal,
): Sent {
  const schema = answers[answer.status] ?? null;
  if (isEvents(schema)) {
    const stream = sending(
      schema,
      answer.body as AsyncIterable<Event<unknown>>,
      stop,
      stopped,
    );
    streams.add(stream);
    return {
      status: answer.status,
      headers: {
        'Content-Type': 'text/event-stream',
        // What is in front sends each on as it comes, and holds none back to send more at once.
        'X-Accel-Buffering': 'no',
        ...answer.headers,
      },
      text: null,
      stream,
    };
  }
  if (isStreaming(schema)) {
    const { type, stream } = answer.body as Stream;
    if (!schema.sends.includes(type))
      throw new Error(
        `The status ${String(answer.status)} is not declared with the type ${type}.`,
      );
    streams.add(stream);
    return {
      status: answer.status,
      headers: { 'Content-Type': type, ...answer.headers },
      text: null,
      stream,
    };
  }
  const text = textOf(answers, answer);
  return {
    status: answer.status,
    headers: {
      ...(text !== null && { 'Content-Type': 'application/json' }),
      ...answer.headers,
    },
    text,
  };
}

function send(answers: Answers, answer: Reply<Answers>): Response {
  const sent = sentOf(answers, answer);
  return new Response(sent.text, sent);
}

/** The bodies that are sent as they come, which nothing reads before whoever asked. */
const streams = new WeakSet<ReadableStream>();

/**
 * Where a request was asked from. Behind proxies it is what the nearest of them says, in `X-Forwarded-For`,
 * of the one before it, as many back as there are: what is said further back, anybody may have written.
 */
function addressOf(
  c: {
    readonly env: unknown;
    readonly req: { header(name: string): string | undefined };
  },
  proxies: number,
): string {
  const { incoming } = (c.env ?? {}) as {
    readonly incoming?: {
      readonly socket?: { readonly remoteAddress?: string };
    };
  };
  const from = incoming?.socket?.remoteAddress ?? 'unknown';
  if (proxies === 0) return from;
  const said = (c.req.header('X-Forwarded-For') ?? '')
    .split(',')
    .map((each) => each.trim())
    .filter((each) => each !== '');
  return said.at(-proxies) ?? from;
}
