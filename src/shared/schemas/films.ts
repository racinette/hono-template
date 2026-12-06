/** What the endpoints of the films have alike. */
import { z } from 'zod';
import type { JsonSchema, UrlSchema } from '#src/lib/http/types.js';
import { errorNamed } from '#src/shared/schemas/errors.js';
import { idSchema, slugSchema } from '#src/shared/schemas/stored.js';

export const filmNameSchema = slugSchema.describe(
  'The name the film has in URLs. It never changes.',
) satisfies JsonSchema;

export const filmParamsSchema = z
  .object({ film: filmNameSchema })
  .describe('Which film it is.') satisfies UrlSchema;

/** What is said of a film, beside its name, as it is asked for and as it is answered. */
export const facts = {
  title: z
    .string()
    .min(1)
    .max(200)
    .describe('The title it is shown under, by which films are listed.'),
  year: z
    .number()
    .int()
    .min(1870)
    .max(2200)
    .describe('The year it was first shown anywhere.'),
  minutes: z
    .number()
    .int()
    .min(1)
    .max(10_000)
    .describe('How long the film itself runs.'),
};

export const filmSchema = z
  .object({ film: filmNameSchema, ...facts })
  .readonly()
  .describe('The film as it is now.') satisfies JsonSchema;

export const noSuchFilmSchema = errorNamed(
  'noSuchFilm',
  'No film has the name.',
) satisfies JsonSchema;

export const screeningParamsSchema = z
  .object({
    film: filmNameSchema,
    screening: idSchema.describe(
      'The number of the screening, as the film’s screenings give it.',
    ),
  })
  .describe('Which screening, of which film.') satisfies UrlSchema;

export const noSuchScreeningSchema = errorNamed(
  'noSuchScreening',
  'The film has no screening of the number.',
) satisfies JsonSchema;
