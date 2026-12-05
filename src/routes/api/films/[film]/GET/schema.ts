import type { JsonSchema } from '#src/lib/http/types.ts';
import { filmSchema } from '#src/shared/schemas/films.ts';
import { momentSchema } from '#src/shared/schemas/stored.ts';

export { filmParamsSchema as paramsSchema } from '#src/shared/schemas/films.ts';

export const answerSchema = filmSchema
  .unwrap()
  .extend({
    nextScreening: momentSchema
      .nullable()
      .describe('When it is shown next; null where no screening is to come.'),
  })
  .readonly()
  .describe('The film, and when it is shown next.') satisfies JsonSchema;
