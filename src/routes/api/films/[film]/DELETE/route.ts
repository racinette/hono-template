import { reply } from '#src/http/endpoint.ts';
import { noSuchFilm } from '#src/shared/functions/noSuchFilm.ts';
import { remove } from '#src/shared/methods/remove.ts';
import { removeFilm } from './queries.ts';
import { filmParamsSchema, noSuchFilmSchema } from './schema.ts';

export const route = remove({
  summary: 'Take a film out',
  description: 'With its actors and its screenings.',
  params: filmParamsSchema,
  answers: { 204: null, 404: noSuchFilmSchema },
  write: async ({ db, params }) => {
    const removed = await removeFilm(db, params.film);
    return removed === undefined ? noSuchFilm : reply(204, null);
  },
});
