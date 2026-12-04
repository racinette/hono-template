import { z } from 'zod';
import type { JsonSchema } from '#src/http/types.ts';
import { momentSchema } from '#src/shared/schemas/stored.ts';

export { filmParamsSchema as paramsSchema } from '#src/shared/schemas/films.ts';

/** A film's screenings to come, the soonest first. */
export const answerSchema = z
  .object({
    screenings: z
      .array(z.object({ startsAt: momentSchema, auditorium: z.string() }))
      .readonly(),
  })
  .readonly() satisfies JsonSchema;
