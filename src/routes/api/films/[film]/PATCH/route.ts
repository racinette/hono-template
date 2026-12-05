import { reply } from '#src/lib/http/reply.js';
import { noSuchFilm } from '#src/shared/functions/noSuchFilm.js';
import { PATCH } from '#src/methods.js';
import { noSuchFilmSchema } from '#src/shared/schemas/films.js';
import { changeFilm } from './queries.js';
import { answerSchema, bodySchema, paramsSchema } from './schema.js';

export const route = PATCH({
  summary: 'Change a film',
  description: 'What the body names changes, and the rest stays as it is.',
  params: paramsSchema,
  body: bodySchema,
  answers: { 200: answerSchema, 404: noSuchFilmSchema },
  handle: async ({ db }, { params, body }) => {
    const film = await changeFilm(db, params.film, body);
    return film === undefined ? noSuchFilm : reply(200, film);
  },
});
