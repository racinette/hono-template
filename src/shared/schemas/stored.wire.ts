/**
 * The values the database holds, as JSON has them and nothing more: what `stored.ts` is in what
 * `npm run build:wire` writes, for a client, which reads the JSON and has no database.
 */
import { z } from 'zod';
import type { JsonSchema } from '#src/lib/http/types.js';

/** A moment: ISO 8601 text in UTC, to the millisecond. */
export const momentSchema = z.iso.datetime() satisfies JsonSchema;

/** A number the database gave a row: its digits as text, as it may be more than a number of JSON holds. */
export const idSchema = z
  .string()
  .regex(/^[1-9][0-9]{0,17}$/) satisfies JsonSchema;

/** A name as a URL has it: written in lower case, and read in any. */
export const slugSchema = z
  .string()
  .regex(/^[A-Za-z0-9]+(-[A-Za-z0-9]+)*$/)
  .max(100) satisfies JsonSchema;
