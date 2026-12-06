import { reply } from '#src/lib/http/reply.js';
import { GET } from '#src/methods.js';
import {
  answerSchema,
  noPosterSchema,
  noPostersSchema,
  paramsSchema,
} from './schema.js';

export const route = GET({
  summary: 'The poster of a film',
  description:
    'The picture as it was given, of the type it was given as. Its ETag is of when it was given, so it is sent again only once it is another.',
  params: paramsSchema,
  answers: { 200: answerSchema, 404: noPosterSchema, 503: noPostersSchema },
  handle: async ({ posters, log }, { params: { film } }) => {
    const found = await posters.of(film);
    if ('error' in found) {
      log.warn({ err: found.error, film }, 'A poster was not read.');
      return reply(
        503,
        { error: 'noPosters', message: 'Ask again in a while.' },
        { 'Retry-After': '5' },
      );
    }
    if (found.output === null)
      return reply(404, {
        error: 'noPoster',
        message: 'This film has no poster.',
      });
    const { type, bytes, keptAtMs, stream } = found.output;
    // The bytes go on as they come: none of them is held here, nor read to make the ETag.
    return reply(
      200,
      { type, stream },
      {
        'Content-Length': String(bytes),
        ETag: `"${String(bytes)}-${String(Math.trunc(keptAtMs))}"`,
      },
    );
  },
});
