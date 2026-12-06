/**
 * What an endpoint is declared with: `GET`, `POST`, `PUT`, `PATCH` and `DELETE`, of the library, for this API's
 * context. A GET's handler has the database by a type that only reads, and any other's by one that writes too.
 *
 * What every request goes through first is a middleware of `middlewares/`, and a set of methods is behind
 * those it names, in their order, `open.through(limited).through(signedIn)`: its handlers have what they add
 * to the context. An endpoint that is behind others, or none, is declared with a set of its own name,
 * `open.GET({ ... })`.
 */
import type { Reader, Writer } from './database/types.js';
import { methods } from './lib/http/methods.js';
import { alone } from './middlewares/alone.js';
import { limited } from './middlewares/limited.js';
import { signedIn } from './middlewares/signedIn.js';
import type { Context } from './types.js';

/** Behind nothing: for what says whether the API is there, which whatever runs it asks over and over. */
export const open = methods<Context<Reader>, Context<Writer>>();

/** Whoever asks is counted, and who writes is known. */
const counted = open.through(limited);
export const { GET } = counted;
const known = counted.through(signedIn);
export const { POST } = known;
/** What changes what a URL names is alone with it. */
export const { PUT, PATCH, DELETE } = known.through(alone);
