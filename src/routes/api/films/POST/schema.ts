import { z } from 'zod';
import type { JsonSchema } from '#src/http/types.ts';
import { errorNamed } from '#src/shared/schemas/errors.ts';
import { facts } from '#src/shared/schemas/films.ts';
import { slugSchema } from '#src/shared/schemas/stored.ts';

export const bodySchema = z.strictObject({
  film: slugSchema,
  ...facts,
  /** As they are billed. */
  actors: z.array(z.string().min(1).max(200)).max(100),
}) satisfies JsonSchema;

export { filmSchema as answerSchema } from '#src/shared/schemas/films.ts';

export const filmTakenSchema = errorNamed(
  'filmTaken',
  'Another film has the name.',
) satisfies JsonSchema;
