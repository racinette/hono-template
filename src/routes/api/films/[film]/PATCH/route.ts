import { reply } from '#src/http/endpoint.ts';
import { noSuchFilm } from '#src/shared/functions/noSuchFilm.ts';
import { patch } from '#src/shared/methods/patch.ts';
import {
  filmParamsSchema,
  filmSchema,
  noSuchFilmSchema,
} from '#src/shared/schemas/films.ts';
import { changeFilm } from './queries.ts';
import { filmChangeSchema } from './schema.ts';

export const route = patch({
  summary: 'Change a film',
  description: 'What the body names changes, and the rest stays as it is.',
  params: filmParamsSchema,
  body: filmChangeSchema,
  answers: { 200: filmSchema, 404: noSuchFilmSchema },
  write: async ({ db, params, body }) => {
    const film = await changeFilm(db, params.film, body);
    return film === undefined ? noSuchFilm : reply(200, film);
  },
});
