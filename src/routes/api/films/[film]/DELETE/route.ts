import { reply } from '#src/lib/http/reply.js';
import { noSuchFilm } from '#src/shared/functions/noSuchFilm.js';
import { DELETE } from '#src/methods.js';
import { noSuchFilmSchema } from '#src/shared/schemas/films.js';
import { removeFilm } from './queries.js';
import { paramsSchema } from './schema.js';

export const route = DELETE({
  summary: 'Take a film out',
  description: 'With its actors and its screenings.',
  params: paramsSchema,
  answers: { 204: null, 404: noSuchFilmSchema },
  handle: async ({ db }, { params }) => {
    const removed = await removeFilm(db, params.film);
    return removed === undefined ? noSuchFilm : reply(204, null);
  },
});
