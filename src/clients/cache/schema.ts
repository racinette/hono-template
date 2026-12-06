import { z } from 'zod';
import type { JsonSchema } from '#src/lib/http/types.js';

const ratingSchema = z
  .object({ stars: z.number(), reviews: z.number().int() })
  .readonly();

/** What is kept of a film: what the reviews said of it, null where they had nothing. */
export const keptRatingSchema = z
  .object({ rating: ratingSchema.nullable() })
  .readonly() satisfies JsonSchema;

/** Whose a key is. */
export const callerSchema = z.string() satisfies JsonSchema;

/** How many more requests somebody may make this minute. */
export const leftSchema = z.number().int() satisfies JsonSchema;
