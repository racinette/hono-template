import { reply } from '#src/http/reply.ts';
import { noSuchFilm } from '#src/shared/functions/noSuchFilm.ts';
import { GET } from '#src/shared/methods/GET.ts';
import { noSuchFilmSchema } from '#src/shared/schemas/films.ts';
import { billedAs } from './queries.ts';
import { answerSchema, noReviewsSchema, paramsSchema } from './schema.ts';

export const route = GET({
  summary: 'What the critics say of a film',
  description: 'As the service that has the reviews says now.',
  params: paramsSchema,
  answers: { 200: answerSchema, 404: noSuchFilmSchema, 502: noReviewsSchema },
  handle: async ({ db, log, reviews }, { params }) => {
    const film = await billedAs(db, params.film);
    if (film === undefined) return noSuchFilm;
    const found = await reviews.ratingOf(film);
    if (!('error' in found)) return reply(200, { rating: found.output });
    log.warn({ err: found.error }, 'The reviews did not say.');
    return reply(502, {
      error: 'noReviews',
      message: 'The reviews cannot be read now.',
    });
  },
});
