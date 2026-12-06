import { z } from 'zod';
import type { JsonSchema, UrlSchema } from '#src/lib/http/types.js';
import { errorNamed } from '#src/shared/schemas/errors.js';
import { filmNameSchema } from '#src/shared/schemas/films.js';
import { idSchema } from '#src/shared/schemas/stored.js';

const screeningSchema = idSchema.describe(
  'The number of the screening, as the film’s screenings give it.',
);
const seatsSchema = z
  .number()
  .int()
  .min(1)
  .max(10)
  .describe('How many seats, side by side.');

export const paramsSchema = z
  .object({ film: filmNameSchema, screening: screeningSchema })
  .describe('Which screening, of which film.') satisfies UrlSchema;

export const bodySchema = z
  .strictObject({ seats: seatsSchema })
  .describe('What to book.') satisfies JsonSchema;

export const answerSchema = z
  .object({
    booking: idSchema.describe('The number of the booking.'),
    screening: screeningSchema,
    seats: seatsSchema,
  })
  .readonly()
  .describe(
    'The booking, as it was made: by this request, or by the one that had its key before.',
  ) satisfies JsonSchema;

export const noSuchScreeningSchema = errorNamed(
  'noSuchScreening',
  'The film has no screening of the number.',
) satisfies JsonSchema;

export const keyUsedSchema = errorNamed(
  'keyUsed',
  'The key named another request before: one of another body, or to another path.',
) satisfies JsonSchema;
