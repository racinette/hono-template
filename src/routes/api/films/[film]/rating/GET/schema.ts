import { z } from 'zod';
import type { JsonSchema } from '#src/lib/http/types.js';
import { errorNamed } from '#src/shared/schemas/errors.js';

export { filmParamsSchema as paramsSchema } from '#src/shared/schemas/films.js';

const ratingSchema = z
  .object({
    stars: z.number().describe('The average of the reviews, from 0 to 5.'),
    reviews: z.number().int().describe('How many critics reviewed it.'),
  })
  .readonly()
  .describe('What the critics gave the film.');

export const answerSchema = z
  .object({
    rating: ratingSchema
      .nullable()
      .describe('What the critics gave it; null where nobody has reviewed it.'),
  })
  .readonly()
  .describe('What the critics say of the film.') satisfies JsonSchema;

export const noReviewsSchema = errorNamed(
  'noReviews',
  'The service that has the reviews is away, or its answer does not read.',
) satisfies JsonSchema;
