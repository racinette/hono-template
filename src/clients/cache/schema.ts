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

/** What holds a lock, which alone lets it go; null where another holds it. */
export const lockSchema = z.string().nullable() satisfies JsonSchema;

/** Whether a lock was let go: not where it was no longer its holder's. */
export const unlockedSchema = z.boolean() satisfies JsonSchema;

/** How many heard what was told. */
export const heardSchema = z.number().int() satisfies JsonSchema;

/** What is said of what is listened to, beside each telling as it comes. */
export const toldSchema = z
  .object({ of: z.string() })
  .readonly() satisfies JsonSchema;

/** How many more requests somebody may make this minute. */
export const leftSchema = z.number().int() satisfies JsonSchema;
