import { z } from 'zod';
import type { JsonSchema } from '#src/http/schemas.ts';
import { errorNamed } from '#src/shared/schemas/errors.ts';
import { facts } from '#src/shared/schemas/films.ts';
import { slugSchema } from '#src/shared/schemas/stored.ts';

export const newFilmSchema = z.strictObject({
  film: slugSchema,
  ...facts,
  /** As they are billed. */
  actors: z.array(z.string().min(1).max(200)).max(100),
}) satisfies JsonSchema;
export type NewFilm = z.infer<typeof newFilmSchema>;

export const filmTakenSchema = errorNamed(
  'filmTaken',
  'Another film has the name.',
) satisfies JsonSchema;
