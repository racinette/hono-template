import type { JsonSchema } from '#src/http/types.ts';
import { filmSchema } from '#src/shared/schemas/films.ts';
import { momentSchema } from '#src/shared/schemas/stored.ts';

export { filmParamsSchema as paramsSchema } from '#src/shared/schemas/films.ts';

/** A film, and when it is shown next, null where no screening of it is to come. */
export const answerSchema = filmSchema
  .unwrap()
  .extend({ nextScreening: momentSchema.nullable() })
  .readonly() satisfies JsonSchema;
