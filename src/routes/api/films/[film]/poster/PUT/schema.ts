import { z } from 'zod';
import { streamed } from '#src/lib/http/streamed.js';
import type { JsonSchema } from '#src/lib/http/types.js';
import { errorNamed } from '#src/shared/schemas/errors.js';

export { filmParamsSchema as paramsSchema } from '#src/shared/schemas/films.js';

/** The picture itself, and nothing around it. */
export const bodySchema = streamed({
  types: ['image/jpeg', 'image/png'],
  mostBytes: 5_000_000,
});

export const answerSchema = z
  .object({
    type: z.enum(bodySchema.types).describe('The type it was sent as.'),
    bytes: z.number().int().describe('How many bytes are kept of it.'),
  })
  .readonly()
  .describe('The poster as it is kept.') satisfies JsonSchema;

export const notKeptSchema = errorNamed(
  'notKept',
  'The poster could not be kept, and the film has the one it had.',
) satisfies JsonSchema;
