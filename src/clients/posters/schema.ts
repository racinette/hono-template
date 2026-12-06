import { z } from 'zod';
import type { JsonSchema } from '#src/lib/http/types.js';

/** The types a poster may be of. */
export const posterTypeSchema = z.enum([
  'image/jpeg',
  'image/png',
]) satisfies JsonSchema;

/** What is said of a poster that is kept, beside its bytes. */
export const posterSchema = z
  .object({
    type: posterTypeSchema,
    bytes: z.number().int().min(0),
    keptAtMs: z.number().describe('When it was kept, in milliseconds.'),
  })
  .readonly() satisfies JsonSchema;

/** What is said of a poster once it is kept. */
export const keptSchema = z
  .object({ bytes: z.number().int().min(0) })
  .readonly() satisfies JsonSchema;
