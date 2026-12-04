import { reply } from '#src/http/reply.ts';
import { noSuchFilm } from '#src/shared/functions/noSuchFilm.ts';
import { DELETE } from '#src/shared/methods/DELETE.ts';
import { noSuchFilmSchema } from '#src/shared/schemas/films.ts';
import { removeFilm } from './queries.ts';
import { paramsSchema } from './schema.ts';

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
