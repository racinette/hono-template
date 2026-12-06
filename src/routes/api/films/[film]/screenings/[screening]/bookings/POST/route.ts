import { reply } from '#src/lib/http/reply.js';
import { once } from '#src/methods.js';
import { noSuchScreening } from '#src/shared/functions/noSuchScreening.js';
import { screeningOf } from '#src/shared/queries/screeningOf.js';
import { noSuchScreeningSchema } from '#src/shared/schemas/films.js';
import { book } from './queries.js';
import {
  answerSchema,
  bodySchema,
  keyUsedSchema,
  paramsSchema,
} from './schema.js';

export const route = once.POST({
  summary: 'Book seats for a screening',
  description:
    'Once for each `Idempotency-Key`: sent again under the same key, as when its answer never came, it books nothing more, and answers with the booking as it was made, and the header `Idempotent-Replayed`.',
  params: paramsSchema,
  body: bodySchema,
  answers: {
    201: answerSchema,
    404: noSuchScreeningSchema,
    422: keyUsedSchema,
  },
  handle: async (
    { tx, afterCommit, cache, log, caller, key, fingerprint },
    { params: { film, screening }, body: { seats } },
  ) => {
    if ((await screeningOf(tx, film, screening)) === undefined)
      return noSuchScreening;
    const booking = await book(tx, {
      screening,
      seats,
      caller,
      key,
      fingerprint,
    });
    // The same request is the same seats of the same screening: what was booked is what is asked.
    if (booking.fingerprint !== fingerprint)
      return reply(422, {
        error: 'keyUsed',
        message: 'This key named another request before.',
      });
    // Whoever watches the seats is told once the booking is kept, and not of one that is not.
    if (!booking.again)
      afterCommit.push(async () => {
        const told = await cache.tell(`seats:${String(screening)}`);
        if ('error' in told)
          log.warn({ err: told.error, screening }, 'A booking was not told.');
      });
    return reply(
      201,
      { booking: booking.id, screening, seats },
      booking.again ? { 'Idempotent-Replayed': 'true' } : {},
    );
  },
});
