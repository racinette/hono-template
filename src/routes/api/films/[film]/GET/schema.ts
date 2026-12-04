import { z } from 'zod';
import type { JsonSchema } from '#src/http/schemas.ts';
import { filmSchema } from '#src/shared/schemas/films.ts';
import { momentSchema } from '#src/shared/schemas/stored.ts';

/** A film, and when it is shown next, null where no screening of it is to come. */
export const shownFilmSchema = filmSchema
  .unwrap()
  .extend({ nextScreening: momentSchema.nullable() })
  .readonly() satisfies JsonSchema;
export type ShownFilm = z.infer<typeof shownFilmSchema>;
