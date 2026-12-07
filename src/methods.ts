/**
 * What an endpoint is declared with: `GET`, `POST`, `PUT`, `PATCH` and `DELETE`, of the library, for this API's
 * context.
 *
 * What every request goes through first is a middleware of `middlewares/`, and a set of methods is behind
 * those it names, in their order, `open.through(limited).through(signedIn)`: its handlers have what they add
 * to the context. An endpoint that is behind others, or none, is declared with a set of its own name,
 * `open.GET({ ... })`.
 */
import { methods } from './lib/http/methods.js';
import { alone } from './middlewares/alone.js';
import { inSnapshot } from './middlewares/inSnapshot.js';
import { inTransaction } from './middlewares/inTransaction.js';
import { keyed } from './middlewares/keyed.js';
import { limited } from './middlewares/limited.js';
import { signedIn } from './middlewares/signedIn.js';
import { uncached } from './middlewares/uncached.js';
import type { Context } from './types.js';

/**
 * Behind nothing but what says how an answer is kept where its endpoint has not: for what says whether the API
 * is there, which whatever runs it asks over and over.
 */
export const open = methods<Context>().through(uncached);

/** Whoever asks is counted by where they ask from, and who writes is known, and counted again as who they are. */
const counted = open.through(limited);
export const { GET } = counted;
/** What reads in several queries reads the database as it was when asked: its handler has `tx`, and no `db`. */
export const consistent = counted.through(inSnapshot);
const known = counted.through(signedIn).through(limited);
/** What adds something does all of it or none: its handler has `tx`, and no `db`. */
const whole = known.through(inTransaction);
export const { POST } = whole;
/** What must not be done twice where it is sent twice is named by its caller: its handler has `key`. */
export const once = whole.through(keyed);
/** What changes what a URL names is alone with it. */
export const { PUT, PATCH, DELETE } = known.through(alone);
