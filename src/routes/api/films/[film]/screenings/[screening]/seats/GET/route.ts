import { reply } from '#src/lib/http/reply.js';
import { GET } from '#src/methods.js';
import { noSuchScreening } from '#src/shared/functions/noSuchScreening.js';
import { screeningOf } from '#src/shared/queries/screeningOf.js';
import { noSuchScreeningSchema } from '#src/shared/schemas/films.js';
import { seatsAs } from './queries.js';
import { answerSchema, noEventsSchema, paramsSchema } from './schema.js';

export const route = GET({
  summary: 'The seats booked for a screening, as they are booked',
  description:
    'Server-sent events, for as long as they are listened to: how many seats are booked now, and again after each booking.',
  params: paramsSchema,
  answers: {
    200: answerSchema,
    404: noSuchScreeningSchema,
    503: noEventsSchema,
  },
  handle: async (
    { db, cache, log },
    { params: { film, screening }, signal },
  ) => {
    if ((await screeningOf(db, film, screening)) === undefined)
      return noSuchScreening;
    // Listened to before the seats are first read, so that no booking between the two is missed.
    const told = await cache.told(`seats:${String(screening)}`);
    if ('error' in told) {
      log.warn({ err: told.error, screening }, 'No booking is told.');
      return reply(
        503,
        { error: 'noEvents', message: 'Ask again in a while.' },
        { 'Retry-After': '5' },
      );
    }
    return reply(200, seatsAs(db, screening, told.output.stream, signal));
  },
});
