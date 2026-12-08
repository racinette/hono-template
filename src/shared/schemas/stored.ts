/**
 * The values the database holds, as an answer gives them: each schema's wire form is JSON, that of
 * `stored.wire.ts`, and what it holds is what a row has, so a route gives an answer its rows as they were read.
 */
import { z } from 'zod';
import { slug } from '#src/database/domains.js';
import type { Slug } from '#src/database/types.js';
import type { JsonSchema } from '#src/lib/http/types.js';
import * as wire from './stored.wire.js';

/** A moment: a Date where it is held. */
export const momentSchema = z.codec(wire.momentSchema, z.date(), {
  decode: (text) => new Date(text),
  encode: (moment) => moment.toISOString(),
}) satisfies JsonSchema;

/** A number the database gave a row: a bigint where it is held. */
export const idSchema = z.codec(wire.idSchema, z.bigint(), {
  decode: (text) => BigInt(text),
  encode: (id) => String(id),
}) satisfies JsonSchema;

/** A name as a URL has it: read in any case, and held in lower case. */
export const slugSchema = z.codec(wire.slugSchema, z.custom<Slug>(), {
  decode: (text) => slug(text.toLowerCase()),
  encode: (name) => name,
}) satisfies JsonSchema;
