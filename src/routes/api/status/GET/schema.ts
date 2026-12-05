import { z } from 'zod';
import type { JsonSchema } from '#src/lib/http/types.ts';
import { momentSchema } from '#src/shared/schemas/stored.ts';

export const answerSchema = z
  .object({
    now: momentSchema.describe('The time by the database’s clock.'),
  })
  .readonly()
  .describe('The API and its database answer.') satisfies JsonSchema;
