/**
 * The values the database holds, as an answer gives them: each schema's wire form is JSON, and what it
 * holds is what a row has, so a route gives an answer its rows as they were read.
 */
import { z } from 'zod';
import { slug } from '#src/database/domains.ts';
import type { Slug } from '#src/database/types.ts';
import type { JsonSchema } from '#src/lib/http/types.ts';

/** A moment: ISO 8601 text in UTC, to the millisecond. */
export const momentSchema = z.codec(z.iso.datetime(), z.date(), {
  decode: (text) => new Date(text),
  encode: (moment) => moment.toISOString(),
}) satisfies JsonSchema;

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
