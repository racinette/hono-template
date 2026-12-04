import { reply } from '#src/http/reply.ts';
import { GET } from '#src/shared/methods/GET.ts';
import { noSuchFilm } from '#src/shared/functions/noSuchFilm.ts';
import { filmNamed } from '#src/shared/queries/filmNamed.ts';
import { noSuchFilmSchema } from '#src/shared/schemas/films.ts';
import { screeningsOf } from './queries.ts';
import { answerSchema, paramsSchema } from './schema.ts';

export const route = GET({
  summary: 'When a film is shown',
  description:
    'Its next twenty screenings, the soonest first. They are announced days ahead, so an answer lives a minute.',
  params: paramsSchema,
  answers: { 200: answerSchema, 404: noSuchFilmSchema },
  handle: async ({ db }, { params: { film } }) => {
    if ((await filmNamed(db, film)) === undefined) return noSuchFilm;
    return reply(
      200,
      { screenings: await screeningsOf(db, film, 20) },
      { 'Cache-Control': 'public, max-age=60' },
    );
  },
});
