import { reply } from '#src/lib/http/reply.js';
import { noSuchFilm } from '#src/shared/functions/noSuchFilm.js';
import { GET } from '#src/methods.js';
import { noSuchFilmSchema } from '#src/shared/schemas/films.js';
import { billedAs } from './queries.js';
import { answerSchema, noReviewsSchema, paramsSchema } from './schema.js';

export const route = GET({
  summary: 'What the critics say of a film',
  description:
    'As the service that has the reviews says, which is asked again after a few minutes.',
  params: paramsSchema,
  answers: { 200: answerSchema, 404: noSuchFilmSchema, 502: noReviewsSchema },
  handle: async ({ cache, db, log, reviews }, { params }) => {
    const film = await billedAs(db, params.film);
    if (film === undefined) return noSuchFilm;
    const kept = await cache.ratingOf(params.film);
    if ('error' in kept)
      log.warn({ err: kept.error }, 'The cache did not say.');
    else if (kept.output !== null) return reply(200, kept.output);
    const found = await reviews.ratingOf(film);
    if ('error' in found) {
      log.warn({ err: found.error }, 'The reviews did not say.');
      return reply(502, {
        error: 'noReviews',
        message: 'The reviews cannot be read now.',
      });
    }
    const said = { rating: found.output };
    const keeping = await cache.keepRating(params.film, said);
    if ('error' in keeping)
      log.warn({ err: keeping.error }, 'The cache did not keep it.');
    return reply(200, said);
  },
});
