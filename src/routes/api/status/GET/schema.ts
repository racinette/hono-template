import { z } from 'zod';
import type { JsonSchema } from '#src/http/schemas.ts';
import { momentSchema } from '#src/shared/schemas/stored.ts';

/** The time by the database's clock. */
export const statusSchema = z
  .object({ now: momentSchema })
  .readonly() satisfies JsonSchema;
export type Status = z.infer<typeof statusSchema>;
