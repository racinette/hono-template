import { z } from 'zod';
import type { JsonSchema } from '#src/http/types.ts';
import { errorNamed } from '#src/shared/schemas/errors.ts';

export { filmParamsSchema as paramsSchema } from '#src/shared/schemas/films.ts';

/** What the critics gave a film, of five stars, and how many of them; null where nobody has reviewed it. */
export const answerSchema = z
  .object({
    rating: z
      .object({ stars: z.number(), reviews: z.number().int() })
      .nullable(),
  })
  .readonly() satisfies JsonSchema;

export const noReviewsSchema = errorNamed(
  'noReviews',
  'The service that has the reviews is away, or its answer does not read.',
) satisfies JsonSchema;
