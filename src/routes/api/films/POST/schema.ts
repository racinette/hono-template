import { z } from 'zod';
import type { JsonSchema } from '#src/lib/http/types.js';
import { errorNamed } from '#src/shared/schemas/errors.js';
import { facts, filmNameSchema } from '#src/shared/schemas/films.js';

export const bodySchema = z
  .strictObject({
    film: filmNameSchema,
    ...facts,
    actors: z
      .array(z.string().min(1).max(200))
      .max(100)
      .describe('The names of its actors, as they are billed.'),
  })
  .describe('The film to add.') satisfies JsonSchema;

export { filmSchema as answerSchema } from '#src/shared/schemas/films.js';

export const filmTakenSchema = errorNamed(
  'filmTaken',
  'Another film has the name.',
) satisfies JsonSchema;
