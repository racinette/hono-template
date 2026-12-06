import { z } from 'zod';
import { events } from '#src/lib/http/events.js';
import type { JsonSchema } from '#src/lib/http/types.js';
import { errorNamed } from '#src/shared/schemas/errors.js';

export { screeningParamsSchema as paramsSchema } from '#src/shared/schemas/films.js';

const seatsSchema = z
  .object({
    seats: z.number().int().describe('How many seats are booked by now.'),
  })
  .readonly()
  .describe('The seats that are booked for the screening, as that changes.');

/** An event as it is, and one for each booking after. */
export const answerSchema = events(seatsSchema);

export const noEventsSchema = errorNamed(
  'noEvents',
  'Nothing says now when a seat is booked.',
) satisfies JsonSchema;
