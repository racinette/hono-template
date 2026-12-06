import { reply } from '#src/lib/http/reply.js';
import { once } from '#src/methods.js';
import { book, screeningOf } from './queries.js';
import {
  answerSchema,
  bodySchema,
  keyUsedSchema,
  noSuchScreeningSchema,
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
    { tx, caller, key, fingerprint },
    { params: { film, screening }, body: { seats } },
  ) => {
    if ((await screeningOf(tx, film, screening)) === undefined)
      return reply(404, {
        error: 'noSuchScreening',
        message: 'The film has no screening of this number.',
      });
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
    return reply(
      201,
      { booking: booking.id, screening, seats },
      booking.again ? { 'Idempotent-Replayed': 'true' } : {},
    );
  },
});
