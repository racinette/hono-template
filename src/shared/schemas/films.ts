/** What the endpoints of one film have alike. */
import { z } from 'zod';
import type { JsonSchema, UrlSchema } from '#src/http/schemas.ts';
import { errorNamed } from '#src/shared/schemas/errors.ts';
import { slugSchema } from '#src/shared/schemas/stored.ts';

export const filmParamsSchema = z.object({
  film: slugSchema,
}) satisfies UrlSchema;

export const noSuchFilmSchema = errorNamed(
  'noSuchFilm',
  'No film has the name.',
) satisfies JsonSchema;
