import { reply } from '#src/lib/http/reply.js';
import { consistent } from '#src/methods.js';
import { noSuchFilm } from '#src/shared/functions/noSuchFilm.js';
import { filmNamed } from '#src/shared/queries/filmNamed.js';
import { noSuchFilmSchema } from '#src/shared/schemas/films.js';
import { screeningsOf } from './queries.js';
import { answerSchema, paramsSchema } from './schema.js';

export const route = consistent.GET({
  summary: 'When a film is shown',
  description:
    'Its next twenty screenings, the soonest first. They are announced days ahead, so an answer lives a minute.',
  params: paramsSchema,
  answers: { 200: answerSchema, 404: noSuchFilmSchema },
  // The film and its screenings as they were at once: not one that is gone by the time they are read.
  handle: async ({ tx }, { params: { film } }) => {
    if ((await filmNamed(tx, film)) === undefined) return noSuchFilm;
    return reply(
      200,
      { screenings: await screeningsOf(tx, film, 20) },
      { 'Cache-Control': 'public, max-age=60' },
    );
  },
});
