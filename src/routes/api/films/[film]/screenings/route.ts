import { reply } from '#src/http/endpoint.ts';
import { endpoint } from '#src/shared/functions/endpoint.ts';
import { noSuchFilm } from '#src/shared/functions/noSuchFilm.ts';
import { filmNamed } from '#src/shared/queries/filmNamed.ts';
import {
  filmParamsSchema,
  noSuchFilmSchema,
} from '#src/shared/schemas/films.ts';
import { screeningsOf } from './queries.ts';
import { screeningsSchema } from './schema.ts';

export const route = endpoint({
  summary: 'When a film is shown',
  description:
    'Its next twenty screenings, the soonest first. They are announced days ahead, so an answer lives a minute.',
  params: filmParamsSchema,
  answers: { 200: screeningsSchema, 404: noSuchFilmSchema },
  read: async ({ db, params: { film } }) => {
    if ((await filmNamed(db, film)) === undefined) return noSuchFilm;
    return reply(
      200,
      { screenings: await screeningsOf(db, film, 20) },
      { 'Cache-Control': 'public, max-age=60' },
    );
  },
});
