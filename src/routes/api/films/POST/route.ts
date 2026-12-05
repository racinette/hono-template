import { reply } from '#src/lib/http/reply.js';
import { POST } from '#src/methods.js';
import { addFilm } from './queries.js';
import { answerSchema, bodySchema, filmTakenSchema } from './schema.js';

export const route = POST({
  summary: 'Add a film',
  description: 'With its actors, as they are billed, under a name no film has.',
  body: bodySchema,
  answers: { 201: answerSchema, 409: filmTakenSchema },
  handle: async ({ db, log, caller }, { body }) => {
    const film = await db.transaction().execute((tx) => addFilm(tx, body));
    if (film !== undefined) {
      log.info({ caller, film: film.film }, 'A film was added.');
      return reply(201, film);
    }
    return reply(409, {
      error: 'filmTaken',
      message: 'Another film has this name.',
    });
  },
});
