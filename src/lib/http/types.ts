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

/** The statuses something answers with, each with the schema of its body, or null where it has none. */
export type Answers = {
  readonly [status: number]: JsonSchema | null;
};

export type Headers = { readonly [name: string]: string };

/** What a body is as its schema holds it, written or read: null where there is no schema. */
export type Body<Schema> = Schema extends JsonSchema ? z.output<Schema> : null;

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
};

/** What every endpoint is, apart from how it is handled. */
type Described<Verb extends Method, Declared extends Answers> = {
  readonly method: Verb;
  readonly summary: string;
  readonly description?: string;
  /** The parameters of the path, one for each of its folders in brackets. */
  readonly params: z.ZodObject & UrlSchema;
  readonly query: z.ZodObject & UrlSchema;
  /** The body it takes, which a request then has; null where it takes none, and none is read. */
  readonly body: JsonSchema | null;
  readonly answers: Declared;
  /** The answers it may be given instead of its own, which are of other statuses: what an API has all its endpoints do. */
  readonly also?: Answers;
};

/**
 * An endpoint: a method of a path, whose folder is both. It is declared in the folder's `route.ts` with what
 * it reads of a request, every status it answers with and the schema of each one's body, and how it is
 * answered. What a status means, and what any body looks like, is the endpoint's to say.
 *
 * `handle` is given what the server is (`Given`), and what the schemas of its parameters, its query and its
 * body read of the request. It answers with a status it declares, its body as that status's schema holds it,
 * or with a reply it may be given instead (`Instead`), by what comes before it.
 */
export type Endpoint<
  Verb extends Method,
  Given,
  Params extends z.ZodObject & UrlSchema = z.ZodObject & UrlSchema,
  Query extends z.ZodObject & UrlSchema = z.ZodObject & UrlSchema,
  Taken extends JsonSchema | null = JsonSchema | null,
  Declared extends Answers = Answers,
  Instead = never,
> = Described<Verb, Declared> & {
  readonly handle: (
    given: Given,
    request: Asked<z.output<Params>, z.output<Query>, Body<Taken>>,
  ) => Promise<Reply<Declared> | Instead>;
};

/**
 * Any endpoint of a method, as the server has it. What its `handle` is given of a request is of the types of
 * its own schemas, which only it knows, so here each is `never`: an endpoint of any parameters, query and body
 * is one, while what it is given (`Given`) and its method are still its own. The server reads the request by
 * the endpoint's schemas, and says so where it calls it.
 */
export type AnyEndpoint<Verb extends Method, Given> = Described<
  Verb,
  Answers
> & {
  readonly handle: (
    given: Given,
    request: Asked<never, never, never>,
  ) => Promise<Reply<Answers>>;
};

/** The endpoints by their path and their method: a GET is given another thing than the methods that write. */
export type Routes<Reading = never, Writing = never> = {
  readonly [path: string]: {
    readonly GET?: AnyEndpoint<'GET', Reading>;
    readonly POST?: AnyEndpoint<'POST', Writing>;
    readonly PUT?: AnyEndpoint<'PUT', Writing>;
    readonly PATCH?: AnyEndpoint<'PATCH', Writing>;
    readonly DELETE?: AnyEndpoint<'DELETE', Writing>;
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
    asked: Read & { readonly params: z.output<Params> },
  ) => Promise<Reply<Statuses>>;
};

/** What a project has come before every endpoint: `before` answers instead of the handler where it gives a reply. */
export type Before<Given, Also extends Answers> = {
  /** The answers `before` may give, which every endpoint then declares beside its own. */
  readonly also?: Also;
  readonly before?: (
    context: Given,
    request: {
      readonly url: URL;
      readonly headers: Request['headers'];
      readonly path: string;
    },
  ) => Promise<Reply<Also> | undefined>;
};
