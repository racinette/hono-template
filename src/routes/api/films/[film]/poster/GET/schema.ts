import { streaming } from '#src/lib/http/streamed.js';
import type { JsonSchema } from '#src/lib/http/types.js';
import { errorNamed } from '#src/shared/schemas/errors.js';

export { filmParamsSchema as paramsSchema } from '#src/shared/schemas/films.js';

/** The picture itself, as it was given. */
export const answerSchema = streaming(['image/jpeg', 'image/png']);

export const noPosterSchema = errorNamed(
  'noPoster',
  'The film has no poster, or there is no such film.',
) satisfies JsonSchema;

export const noPostersSchema = errorNamed(
  'noPosters',
  'The posters cannot be read now.',
) satisfies JsonSchema;
