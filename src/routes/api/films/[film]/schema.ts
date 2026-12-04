import { z } from 'zod';
import type { JsonSchema } from '#src/http/schemas.ts';
import { momentSchema, slugSchema } from '#src/shared/schemas/stored.ts';

/** A film, and when it is shown next, null where no screening of it is to come. */
export const filmSchema = z
  .object({
    film: slugSchema,
    title: z.string(),
    year: z.number().int(),
    minutes: z.number().int().positive(),
    nextScreening: momentSchema.nullable(),
  })
  .readonly() satisfies JsonSchema;
export type Film = z.infer<typeof filmSchema>;
