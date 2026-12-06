/**
 * The values the database holds, as an answer gives them: each schema's wire form is JSON, and what it
 * holds is what a row has, so a route gives an answer its rows as they were read.
 */
import { z } from 'zod';
import { slug } from '#src/database/domains.js';
import type { Slug } from '#src/database/types.js';
import type { JsonSchema } from '#src/lib/http/types.js';

/** A moment: ISO 8601 text in UTC, to the millisecond. */
export const momentSchema = z.codec(z.iso.datetime(), z.date(), {
  decode: (text) => new Date(text),
  encode: (moment) => moment.toISOString(),
}) satisfies JsonSchema;

/**
 * A number the database gave a row: its digits as text, as it may be more than a number of JSON holds, and
 * a bigint where it is held.
 */
export const idSchema = z.codec(
  z.string().regex(/^[1-9][0-9]{0,17}$/),
  z.bigint(),
  { decode: (text) => BigInt(text), encode: (id) => String(id) },
) satisfies JsonSchema;

/** A name as a URL has it: written in lower case, and read in any. */
export const slugSchema = z.codec(
  z
    .string()
    .regex(/^[A-Za-z0-9]+(-[A-Za-z0-9]+)*$/)
    .max(100),
  z.custom<Slug>(),
  {
    decode: (text) => slug(text.toLowerCase()),
    encode: (name) => name,
  },
) satisfies JsonSchema;
