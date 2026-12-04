import { reply } from '#src/http/endpoint.ts';
import { get } from '#src/shared/methods/get.ts';
import { noSuchFilm } from '#src/shared/functions/noSuchFilm.ts';
import { filmNamed } from '#src/shared/queries/filmNamed.ts';
import {
  filmParamsSchema,
  noSuchFilmSchema,
} from '#src/shared/schemas/films.ts';
import { nextScreeningOf } from './queries.ts';
import { shownFilmSchema } from './schema.ts';

export const route = get({
  summary: 'A film',
  description: 'By its name, with the start of its next screening.',
  params: filmParamsSchema,
  answers: { 200: shownFilmSchema, 404: noSuchFilmSchema },
  read: async ({ db, params }) => {
    const film = await filmNamed(db, params.film);
    if (film === undefined) return noSuchFilm;
    const nextScreening = (await nextScreeningOf(db, film.film)) ?? null;
    return reply(200, { ...film, nextScreening });
  },
});
