import type { JsonSchema } from '#src/lib/http/types.js';
import { filmSchema } from '#src/shared/schemas/films.js';
import { momentSchema } from '#src/shared/schemas/stored.js';

export { filmParamsSchema as paramsSchema } from '#src/shared/schemas/films.js';

export const answerSchema = filmSchema
  .unwrap()
  .extend({
    nextScreening: momentSchema
      .nullable()
      .describe('When it is shown next; null where no screening is to come.'),
  })
  .readonly()
  .describe('The film, and when it is shown next.') satisfies JsonSchema;
