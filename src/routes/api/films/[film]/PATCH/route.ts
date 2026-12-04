import { reply } from '#src/http/reply.ts';
import { noSuchFilm } from '#src/shared/functions/noSuchFilm.ts';
import { PATCH } from '#src/shared/methods/PATCH.ts';
import { noSuchFilmSchema } from '#src/shared/schemas/films.ts';
import { changeFilm } from './queries.ts';
import { answerSchema, bodySchema, paramsSchema } from './schema.ts';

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
