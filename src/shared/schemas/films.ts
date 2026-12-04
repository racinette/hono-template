/** What the endpoints of the films have alike. */
import { z } from 'zod';
import type { JsonSchema, UrlSchema } from '#src/http/schemas.ts';
import { errorNamed } from '#src/shared/schemas/errors.ts';
import { slugSchema } from '#src/shared/schemas/stored.ts';

export const filmParamsSchema = z.object({
  film: slugSchema,
}) satisfies UrlSchema;

/** What is said of a film, beside its name, as it is asked for and as it is answered. */
export const facts = {
  title: z.string().min(1).max(200),
  year: z.number().int().min(1870).max(2200),
  minutes: z.number().int().min(1).max(10_000),
};

export const filmSchema = z
  .object({ film: slugSchema, ...facts })
  .readonly() satisfies JsonSchema;

export const noSuchFilmSchema = errorNamed(
  'noSuchFilm',
  'No film has the name.',
) satisfies JsonSchema;
