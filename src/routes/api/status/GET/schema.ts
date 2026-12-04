import { z } from 'zod';
import type { JsonSchema } from '#src/http/types.ts';
import { momentSchema } from '#src/shared/schemas/stored.ts';

/** The time by the database's clock. */
export const answerSchema = z
  .object({ now: momentSchema })
  .readonly() satisfies JsonSchema;
