import { z } from 'zod';
import type { JsonSchema } from '#src/http/schemas.ts';
import { momentSchema } from '#src/shared/schemas/stored.ts';

/** A film's screenings to come, the soonest first. */
export const screeningsSchema = z
  .object({
    screenings: z
      .array(z.object({ startsAt: momentSchema, auditorium: z.string() }))
      .readonly(),
  })
  .readonly() satisfies JsonSchema;
export type Screenings = z.infer<typeof screeningsSchema>;
