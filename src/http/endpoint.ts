/**
 * An endpoint: a GET whose folder is its path, declared in the folder's `route.ts` with its
 * parameters, every status it answers with and the schema of each one's body, and how it is read. What
 * a status means, and what any body looks like, is the endpoint's to say.
 */
import type { z } from 'zod';
import type { JsonSchema, UrlSchema } from './schemas.ts';

/** The statuses something answers with, each with the schema of its body, or null where it has none. */
export type Answers = {
  readonly [status: number]: JsonSchema | null;
};

export type Headers = { readonly [name: string]: string };

/** What a body is before it is written: what its schema holds, or null where there is none. */
type Body<Schema> = Schema extends JsonSchema ? z.output<Schema> : null;

/** One of the answers declared: its status, a body as its schema holds it, and any headers. */
export type Reply<Declared extends Answers> = {
  [Status in keyof Declared & number]: {
    readonly status: Status;
    readonly body: Body<Declared[Status]>;
    readonly headers: Headers;
  };
}[keyof Declared & number];

/** An answer: a status, its body where it has one, and any headers. */
export function reply<const Status extends number>(
  status: Status,
  body: null,
  headers?: Headers,
): { readonly status: Status; readonly body: null; readonly headers: Headers };
export function reply<const Status extends number, const Held>(
  status: Status,
  body: Held,
  headers?: Headers,
): { readonly status: Status; readonly body: Held; readonly headers: Headers };
export function reply(status: number, body: unknown, headers: Headers = {}) {
  return { status, body, headers };
}

/** An endpoint whose `read` is given what the server is (`Given`) with each request. */
export type Endpoint<
  Given,
  Params extends z.ZodObject & UrlSchema = z.ZodObject & UrlSchema,
  Query extends z.ZodObject & UrlSchema = z.ZodObject & UrlSchema,
  Declared extends Answers = Answers,
> = {
  readonly summary: string;
  readonly description?: string;
  /** The parameters of the path, one for each of its folders in brackets. */
  readonly params: Params;
  readonly query: Query;
  readonly answers: Declared;
  /** The answers it may be given instead of its own, which are of other statuses: what an API has all its endpoints do. */
  readonly also?: Answers;
  readonly read: (
    request: Given & {
      readonly url: URL;
      /** The path as its folders write it, `{name}` a parameter. */
      readonly path: string;
      readonly params: z.output<Params>;
      readonly query: z.output<Query>;
    },
  ) => Promise<Reply<Declared>>;
};
