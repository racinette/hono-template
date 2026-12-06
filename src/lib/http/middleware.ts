import type {
  Answers,
  Arrived,
  Middleware,
  Next,
  Reply,
  Sent,
} from './types.js';

/**
 * Declares a middleware: what a request goes through before its endpoint, and its answer after. A set of
 * methods has its endpoints go through it, `methods().through(...)`.
 *
 * `run` says what it reads of the context and what it adds to it, by the types of its parameters:
 *
 *     run: async ({ db }: Pick<Context<Reader>, 'db'>, { headers }, next: Next<{ user: User }>) => {
 *       const user = await userOf(db, headers);
 *       return user ? next({ user }) : reply(401, unauthorized);
 *     }
 *
 * Before `next` nothing of the request is read by a schema, neither a parameter nor the body; after it the answer is there, to give back as it is or with other
 * headers, `{ ...answer, headers }`. What is done around `next`, inside a function that holds something while
 * it runs, holds it for all of the request.
 */
export const middleware = <
  Needs,
  Adds extends object = object,
  const Own extends Answers = Answers,
>(declared: {
  /** Every status it answers with by itself, each with its body's schema: every endpoint behind it declares them too. */
  readonly answers: Own;
  readonly run: (
    context: Needs,
    request: Arrived,
    next: Next<Adds>,
  ) => Promise<Reply<Own> | Sent>;
}): Middleware<Needs, Adds, Own> => declared;
