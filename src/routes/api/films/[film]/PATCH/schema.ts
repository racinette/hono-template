import { z } from 'zod';
import type { JsonSchema } from '#src/lib/http/types.ts';
import { facts } from '#src/shared/schemas/films.ts';

export {
  filmParamsSchema as paramsSchema,
  filmSchema as answerSchema,
} from '#src/shared/schemas/films.ts';

export const bodySchema = z
  .strictObject(facts)
  .partial()
  .refine((change) => Object.keys(change).length > 0, 'Say what changes.')
  .describe(
    'What changes of the film, one thing at least. What is left out stays as it is.',
  ) satisfies JsonSchema;
