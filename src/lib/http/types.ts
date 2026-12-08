/** The types of the library: the wire forms a schema may have, and what an endpoint is declared as. */
import type { z } from 'zod';

/**
 * JSON as it is written. A member that is undefined is left out of the text, as an optional one may be; one
 * named by a symbol is refused, as the text has no place for it.
 */
export type Json =
  | null
  | boolean
  | number
  | string
  | readonly Json[]
  | {
      readonly [key: string]: Json | undefined;
      readonly [key: symbol]: never;
    };

/**
 * A schema whose wire form is JSON, whatever it holds: every exported schema ends in `satisfies
 * JsonSchema`. Zod's core type, since @hono/zod-openapi gives its `ZodType` a method that no object
 * schema of JSON then satisfies.
 */
export type JsonSchema = z.core.$ZodType<unknown, Json>;

/** A schema of what a URL says, all of it text: the parameters of a path or a query. */
export type UrlSchema = z.core.$ZodType<
  unknown,
  { readonly [name: string]: string | undefined }
>;

export type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

/**
 * The statuses something answers with, each with the schema of its body, or null where it has none; or, of a
 * body that is no JSON, the types it may be of, by `streaming` of the library, or the schema of each event it
 * sends for as long as it is listened to, by `events`.
 */
export type Answers = {
  readonly [status: number]: JsonSchema | Streaming | Events | null;
};

export type Headers = { readonly [name: string]: string };

/**
 * A body that is no JSON, as an endpoint declares it, by `streamed` of the library: the types it may be of, as
 * `Content-Type` says them, and the most bytes it may have. No schema reads it.
 */
export type Streamed<Type extends string = string> = {
  readonly types: readonly Type[];
  readonly mostBytes: number;
};

/**
 * Such a body as a handler has it: the type it says it is of, one of those declared, and its bytes as they
 * come, which nothing has read or kept. Past the most it may have the stream fails, and the server answers
 * that it is too large, whatever the handler does then.
 */
export type Stream<Type extends string = string> = {
  readonly type: Type;
  readonly stream: ReadableStream<Uint8Array>;
};

/**
 * An answer's body that is no JSON, as an endpoint declares it, by `streaming` of the library: the types it may
 * be of. The handler gives its bytes as they come, `reply(200, { type, stream })`, and none is held.
 */
export type Streaming<Type extends string = string> = {
  readonly sends: readonly Type[];
};

/**
 * An answer that goes on, as an endpoint declares it, by `events` of the library: server-sent events, each
 * with data its schema writes, and a line that says nothing as often as this while there is none, so that
 * nothing between here and whoever listens takes the silence for the end.
 */
export type Events<Schema extends JsonSchema = JsonSchema> = {
  readonly event: Schema;
  readonly quietMs: number;
};

/** One of them, as a handler gives it: its data as the schema holds it, and where it has them its name and its id. */
export type Event<Data> = {
  readonly data: Data;
  /** What a listener hears it as, `message` where this is left out. */
  readonly event?: string;
  /** What a listener that comes back says it heard last, in `Last-Event-ID`. */
  readonly id?: string;
};

/** What a body is as its schema holds it, written or read: null where there is no schema. */
export type Body<Schema> = Schema extends JsonSchema
  ? z.output<Schema>
  : Schema extends Streamed<infer Type> | Streaming<infer Type>
    ? Stream<Type>
    : Schema extends Events<infer Each>
      ? AsyncIterable<Event<z.output<Each>>>
      : null;

/** One of the answers declared: its status, a body as its schema holds it, and any headers. */
export type Reply<Declared extends Answers> = {
  [Status in keyof Declared & number]: {
    readonly status: Status;
    readonly body: Body<Declared[Status]>;
    readonly headers: Headers;
  };
}[keyof Declared & number];

/** A request as a handler is given it: where it was asked, and what its endpoint's schemas read of it. */
export type Asked<Params, Query, Taken> = {
  readonly url: URL;
  readonly headers: Request['headers'];
  /** The path as its folders write it, `{name}` a parameter. */
  readonly path: string;
  readonly params: Params;
  readonly query: Query;
  readonly body: Taken;
  /**
   * Says when nobody waits for the answer any more: whoever asked has gone, or has stopped listening to an
   * answer that goes on. What waits for something on their behalf stops then.
   */
  readonly signal: AbortSignal;
};

/** What every endpoint is, apart from how it is handled. */
type Described<Verb extends Method, Declared extends Answers> = {
  readonly method: Verb;
  readonly summary: string;
  readonly description?: string;
  /** The parameters of the path, one for each of its folders in brackets. */
  readonly params: z.ZodObject & UrlSchema;
  readonly query: z.ZodObject & UrlSchema;
  /**
   * The body it takes, which a request then has: JSON its schema reads, or bytes of the types it names, as they
   * come; null where it takes none, and none is read.
   */
  readonly body: JsonSchema | Streamed | null;
  readonly answers: Declared;
  /** The answers a request to it may be given instead of its own, which are of other statuses: those of its middlewares, and of what every endpoint of its method does. */
  readonly also?: Answers;
};

/**
 * A request as it arrives, before a schema reads anything of it: what a middleware is given of it.
 */
export type Arrived = {
  readonly method: Method;
  readonly url: URL;
  readonly headers: Request['headers'];
  /** The path as its folders write it, `{name}` a parameter. */
  readonly path: string;
  /** The parameters of the path as the URL writes them, each a text no schema has read. */
  readonly params: { readonly [name: string]: string };
  /** Where it was asked from: the address it came from, or the one the proxies in front say it did. */
  readonly address: string;
  /**
   * Its body as it arrived, byte for byte, which no schema has read: empty where it has none, and null where
   * it is longer than a body may be, which the server answers once the endpoint is reached, or where the
   * endpoint takes it as a stream, which is its handler's alone to read. It is read when this is first asked,
   * and once.
   */
  readonly body: () => Promise<Uint8Array | null>;
};

/**
 * A request whose path and query parameters have been read by its endpoint's schemas: what a middleware
 * declared with `decoded: true` is given of it.
 */
export type Decoded<Params = object, Query = object> = Omit<
  Arrived,
  'params'
> & {
  readonly params: Params;
  readonly query: Query;
};

/** An answer as it is sent: its body is written already, by the schema of its status. */
export type Sent = {
  readonly status: number;
  readonly headers: Headers;
  /** The body as JSON, or null where it has none, or it is no JSON. */
  readonly text: string | null;
  /** The body where it is no JSON: its bytes as they come, of the type `Content-Type` says. */
  readonly stream?: ReadableStream<Uint8Array>;
};

/**
 * What a middleware lets the request on with: it is given what the middleware adds to the context, which
 * whatever comes after has by that name, in place of what had it before; and gives the answer, as it is sent.
 * What the middleware takes out of the context it declares, `removes`.
 */
export type Next<Adds extends object = object> = (
  ...adds: object extends Adds ? [adds?: Adds] : [adds: Adds]
) => Promise<Sent>;

/**
 * How a caller says who they are, as the API's description has it, which is all it is for: what checks it is
 * the middleware that declares it.
 */
export type Scheme =
  | {
      readonly type: 'http';
      /** `bearer` or `basic`, of the `Authorization` header. */
      readonly scheme: string;
      readonly bearerFormat?: string;
      readonly description?: string;
    }
  | {
      readonly type: 'apiKey';
      readonly in: 'header' | 'query' | 'cookie';
      readonly name: string;
      readonly description?: string;
    };

/**
 * What a request goes through before its endpoint, and its answer after: declared with `middleware`, with the
 * statuses it answers with by itself, and how it is run. `run` is given the context (`Needs` is what of it
 * this one reads), the request as it arrived, and `next`. It answers by itself, with a status it declares,
 * or lets the request on, by `next`, whose answer it gives back as it is or with other headers. What comes
 * after has the context without what `removes` names, and with what `next` was given.
 */
export type Middleware<
  Needs,
  Adds extends object = object,
  Own extends Answers = Answers,
  Removes extends PropertyKey = never,
  NeedParams extends object = object,
  NeedQuery extends object = object,
  Read extends boolean = false,
> = {
  readonly answers: Own;
  /** Whether the server reads the path and query parameters by the endpoint's schemas before this runs. */
  readonly decoded?: Read;
  /** What of the context nothing after it has: each name, with `true`. */
  readonly removes?: { readonly [Name in Removes]: true };
  /** How a caller says who they are to it, by the name the description has it under. */
  readonly security?: { readonly [name: string]: Scheme };
  /** The headers of the request it reads, each with what it is: the description has them of every endpoint behind it. */
  readonly headers?: { readonly [name: string]: string };
  readonly run: (
    context: Needs,
    request: Read extends true ? Decoded<NeedParams, NeedQuery> : Arrived,
    next: Next<Adds>,
  ) => Promise<Reply<Own> | Sent>;
};

/** Any middleware, as an endpoint and the server hold it in a list. */
export type AnyMiddleware = {
  readonly answers: Answers;
  readonly decoded?: boolean;
  readonly removes?: { readonly [name: PropertyKey]: true };
  readonly security?: { readonly [name: string]: Scheme };
  readonly headers?: { readonly [name: string]: string };
  readonly run: (
    context: never,
    request: never,
    next: Next,
  ) => Promise<Reply<Answers> | Sent>;
};

/** A context after a middleware: without what it removes, and with what it adds, under a name both have too. */
export type With<Given, Adds, Removes extends PropertyKey = never> = Omit<
  Given,
  keyof Adds | Removes
> &
  Adds;

/**
 * The middlewares an endpoint's requests go through, in their order, from the context the server gives
 * (`Base`) to the one its handler is given.
 */
export type Through<Base> = readonly AnyMiddleware[] & {
  /** Nothing is ever here: it says what the first of them is given. */
  readonly base?: (given: Base) => void;
};

/**
 * An endpoint: a method of a path, whose folder is both. It is declared in the folder's `route.ts` with what
 * it reads of a request, every status it answers with and the schema of each one's body, and how it is
 * answered. What a status means, and what any body looks like, is the endpoint's to say.
 *
 * `handle` is given the context (`Given`), which is what the server gives (`Base`) with what the middlewares
 * of `through` add, and what the schemas of its parameters, its query and its body read of the request. It
 * answers with a status it declares, its body as that status's schema holds it, or with a reply every
 * endpoint of its method may give (`Instead`).
 */
export type Endpoint<
  Verb extends Method,
  Given,
  Params extends z.ZodObject & UrlSchema = z.ZodObject & UrlSchema,
  Query extends z.ZodObject & UrlSchema = z.ZodObject & UrlSchema,
  Taken extends JsonSchema | Streamed | null = JsonSchema | Streamed | null,
  Declared extends Answers = Answers,
  Instead = never,
  Base = Given,
> = Described<Verb, Declared> & {
  /** What a request goes through before it is handled; none where this is left out. */
  readonly through?: Through<Base>;
  readonly handle: (
    given: Given,
    request: Asked<z.output<Params>, z.output<Query>, Body<Taken>>,
  ) => Promise<Reply<Declared> | Instead>;
};

/**
 * Any endpoint of a method, as the server has it, which gives it `Base`. What its `handle` is given is of the
 * types of its own schemas and of its own middlewares, which only it knows, so here each is `never`: an
 * endpoint of any parameters, query, body and middlewares is one. The server reads the request by the
 * endpoint's schemas and runs its middlewares, and says so where it calls it.
 */
export type AnyEndpoint<Verb extends Method, Base> = Described<
  Verb,
  Answers
> & {
  readonly through?: Through<Base>;
  readonly handle: (
    given: never,
    request: Asked<never, never, never>,
  ) => Promise<Reply<Answers>>;
};

/** The endpoints by their path and their method, each given `Given` by the server. */
export type Routes<Given = never> = {
  readonly [path: string]: {
    readonly [Verb in Method]?: AnyEndpoint<Verb, Given>;
  };
};

/** An answer the server makes by itself, to what it is made of: declared as an endpoint's are. */
export type OwnAnswer<Cause> = {
  readonly answers: Answers;
  readonly read: (cause: Cause) => Reply<Answers>;
};

/**
 * What an endpoint is declared with, whatever its method; `Read` is what its handler is given of a request
 * beside the parameters of its path.
 */
export type Declaration<
  Given,
  Params extends z.ZodObject & UrlSchema,
  Statuses extends Answers,
  Read extends object = object,
> = {
  readonly summary: string;
  readonly description: string;
  /** Left out where its path has none. */
  readonly params?: Params;
  /** Every status it answers with, each with its body's schema, or null where it has none. */
  readonly answers: Statuses;
  readonly handle: (
    context: Given,
    asked: Read & {
      readonly params: z.output<Params>;
      /** Says when nobody waits for the answer any more. */
      readonly signal: AbortSignal;
    },
  ) => Promise<Reply<Statuses>>;
};
