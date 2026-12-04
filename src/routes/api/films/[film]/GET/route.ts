import { reply } from '#src/http/reply.ts';
import { noSuchFilm } from '#src/shared/functions/noSuchFilm.ts';
import { GET } from '#src/shared/methods/GET.ts';
import { filmNamed } from '#src/shared/queries/filmNamed.ts';
import { noSuchFilmSchema } from '#src/shared/schemas/films.ts';
import { nextScreeningOf } from './queries.ts';
import { answerSchema, paramsSchema } from './schema.ts';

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
