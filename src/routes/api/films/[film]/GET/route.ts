import { reply } from '#src/lib/http/reply.js';
import { noSuchFilm } from '#src/shared/functions/noSuchFilm.js';
import { GET } from '#src/methods.js';
import { filmNamed } from '#src/shared/queries/filmNamed.js';
import { noSuchFilmSchema } from '#src/shared/schemas/films.js';
import { nextScreeningOf } from './queries.js';
import { answerSchema, paramsSchema } from './schema.js';

export const route = GET({
  summary: 'A film',
  description: 'By its name, with the start of its next screening.',
  params: paramsSchema,
  answers: { 200: answerSchema, 404: noSuchFilmSchema },
  handle: async ({ db }, { params }) => {
    const film = await filmNamed(db, params.film);
    if (film === undefined) return noSuchFilm;
    const nextScreening = (await nextScreeningOf(db, film.film)) ?? null;
    return reply(200, { ...film, nextScreening });
  },
});
