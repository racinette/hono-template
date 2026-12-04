import { reply } from '#src/http/reply.ts';
import { POST } from '#src/shared/methods/POST.ts';
import { addFilm } from './queries.ts';
import { answerSchema, bodySchema, filmTakenSchema } from './schema.ts';

export const route = POST({
  summary: 'Add a film',
  description: 'With its actors, as they are billed, under a name no film has.',
  body: bodySchema,
  answers: { 201: answerSchema, 409: filmTakenSchema },
  handle: async ({ db }, { body }) => {
    const film = await db.transaction().execute((tx) => addFilm(tx, body));
    if (film !== undefined) return reply(201, film);
    return reply(409, {
      error: 'filmTaken',
      message: 'Another film has this name.',
    });
  },
});
