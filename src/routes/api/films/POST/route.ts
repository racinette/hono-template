import { reply } from '#src/http/endpoint.ts';
import { post } from '#src/shared/methods/post.ts';
import { filmSchema } from '#src/shared/schemas/films.ts';
import { addFilm } from './queries.ts';
import { filmTakenSchema, newFilmSchema } from './schema.ts';

export const route = post({
  summary: 'Add a film',
  description: 'With its actors, as they are billed, under a name no film has.',
  body: newFilmSchema,
  answers: { 201: filmSchema, 409: filmTakenSchema },
  write: async ({ db, body }) => {
    const film = await addFilm(db, body);
    if (film !== undefined) return reply(201, film);
    return reply(409, {
      error: 'filmTaken',
      message: 'Another film has this name.',
    });
  },
});
