import { z } from 'zod';
import type { JsonSchema } from '#src/http/types.ts';
import { facts } from '#src/shared/schemas/films.ts';

export {
  filmParamsSchema as paramsSchema,
  filmSchema as answerSchema,
} from '#src/shared/schemas/films.ts';

/** What changes of a film; what is left out stays as it is. */
export const bodySchema = z
  .strictObject(facts)
  .partial()
  .refine(
    (change) => Object.keys(change).length > 0,
    'Say what changes.',
  ) satisfies JsonSchema;
