import { reply } from '#src/lib/http/reply.js';
import { PUT } from '#src/methods.js';
import { noSuchFilm } from '#src/shared/functions/noSuchFilm.js';
import { filmNamed } from '#src/shared/queries/filmNamed.js';
import { noSuchFilmSchema } from '#src/shared/schemas/films.js';
import {
  answerSchema,
  bodySchema,
  notKeptSchema,
  paramsSchema,
} from './schema.js';

export const route = PUT({
  summary: 'Give a film its poster',
  description:
    'The picture is the body, as it is, of the type `Content-Type` says: it takes the place of the poster the film had.',
  params: paramsSchema,
  body: bodySchema,
  answers: { 200: answerSchema, 404: noSuchFilmSchema, 507: notKeptSchema },
  handle: async ({ db, posters, log }, { params: { film }, body }) => {
    if ((await filmNamed(db, film)) === undefined) return noSuchFilm;
    // The bytes go on as they come: none of them is held here.
    const kept = await posters.keep(film, body.type, body.stream);
    if ('error' in kept) {
      log.warn({ err: kept.error, film }, 'A poster was not kept.');
      return reply(507, {
        error: 'notKept',
        message: 'The poster could not be kept.',
      });
    }
    return reply(200, { type: body.type, bytes: kept.output.bytes });
  },
});
