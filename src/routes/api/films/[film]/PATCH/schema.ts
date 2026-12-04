import { z } from 'zod';
import type { JsonSchema } from '#src/http/schemas.ts';
import { facts } from '#src/shared/schemas/films.ts';

/** What changes of a film; what is left out stays as it is. */
export const filmChangeSchema = z
  .strictObject(facts)
  .partial()
  .refine(
    (change) => Object.keys(change).length > 0,
    'Say what changes.',
  ) satisfies JsonSchema;
export type FilmChange = z.infer<typeof filmChangeSchema>;
