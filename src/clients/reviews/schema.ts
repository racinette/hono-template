import { z } from 'zod';
import type { JsonSchema } from '#src/lib/http/types.ts';

/** What the reviews answer of a film they have. */
export const ratingSchema = z
  .object({
    stars: z.number().min(0).max(5),
    reviews: z.number().int().positive(),
  })
  .readonly() satisfies JsonSchema;
