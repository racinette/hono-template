import { z } from 'zod';
import type { JsonSchema } from '#src/lib/http/types.js';
import { momentSchema } from '#src/shared/schemas/stored.js';

export { filmParamsSchema as paramsSchema } from '#src/shared/schemas/films.js';

const screeningSchema = z
  .object({
    startsAt: momentSchema.describe('When the film itself begins.'),
    auditorium: z.string().describe('The auditorium, as its door names it.'),
  })
  .readonly()
  .describe('A screening of the film.');

export const answerSchema = z
  .object({
    screenings: z
      .array(screeningSchema)
      .readonly()
      .describe('Those to come, the soonest first, twenty at most.'),
  })
  .readonly()
  .describe('The film’s next screenings.') satisfies JsonSchema;
