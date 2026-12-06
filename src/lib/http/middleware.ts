import type {
  Answers,
  Arrived,
  Middleware,
  Next,
  Reply,
  Scheme,
  Sent,
} from './types.js';

/**
 * Declares a middleware: what a request goes through before its endpoint, and its answer after. A set of
 * methods has its endpoints go through it, `methods().through(...)`.
 *
 * `run` says what it reads of the context and what it adds to it, by the types of its parameters:
 *
 *     run: async ({ db }: Pick<Context, 'db'>, { headers }, next: Next<{ user: User }>) => {
 *       const user = await userOf(db, headers);
 *       return user ? next({ user }) : reply(401, unauthorized);
 *     }
 *
 * Before `next` nothing of the request is read by a schema, neither a parameter nor the body, which it has as it
 * arrived, `await request.body()`; after it the answer is there, to give back as it is or with other
 * headers, `{ ...answer, headers }`. What is done around `next`, inside a function that holds something while
 * it runs, holds it for all of the request.
 *
 * What nothing after it is to have of the context it names in `removes`, as what holds a transaction does the
 * pool: `removes: { db: true }`, and `next({ tx })`. A handler behind it has no `db`, by its type and in fact.
 *
 * One that checks who asks says how a caller tells it, `security: { key: { type: 'http', scheme: 'bearer' } }`:
 * the API's description then has it, and each endpoint behind it as one that needs it. It checks nothing.
 *
 * One that reads another header of the request names it, `headers: { 'Idempotency-Key': 'What names the
 * request.' }`: the description has it of each endpoint behind it, and a page of another origin may send it.
 */
export const middleware = <
  Needs,
  Adds extends object = object,
  const Own extends Answers = Answers,
  Removes extends PropertyKey = never,
>(declared: {
  /** Every status it answers with by itself, each with its body's schema: every endpoint behind it declares them too. */
  readonly answers: Own;
  /** What of the context nothing after it has: each name, with `true`. */
  readonly removes?: { readonly [Name in Removes]: true };
  /** How a caller says who they are to it, by the name the description has it under. */
  readonly security?: { readonly [name: string]: Scheme };
  /** The headers of the request it reads, each with what it is: the description has them of every endpoint behind it. */
  readonly headers?: { readonly [name: string]: string };
  readonly run: (
    context: Needs,
    request: Arrived,
    next: Next<Adds>,
  ) => Promise<Reply<Own> | Sent>;
}): Middleware<Needs, Adds, Own, Removes> => declared;
