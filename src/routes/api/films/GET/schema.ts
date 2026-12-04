import { z } from 'zod';
import { cursorOf } from '#src/http/cursor.ts';
import type { JsonSchema, UrlSchema } from '#src/http/types.ts';
import { wholeNumber } from '#src/http/wholeNumber.ts';
import { slugSchema } from '#src/shared/schemas/stored.ts';

/** A film's place in the list, which is by title, and by name among films of one title. */
const cursorSchema = cursorOf(
  z.object({ title: z.string(), film: slugSchema }),
);

export const querySchema = z.strictObject({
  after: cursorSchema.optional(),
  limit: wholeNumber({ min: 1, max: 100 }).default(24),
}) satisfies UrlSchema;

/** A page of the films. `next`, as `after`, is the page that follows; null where this is the last. */
export const answerSchema = z
  .object({
    films: z
      .array(
        z.object({
          film: slugSchema,
          title: z.string(),
          year: z.number().int(),
          /** As they are billed. */
          actors: z.array(z.string()).readonly(),
        }),
      )
      .readonly(),
    next: cursorSchema.nullable(),
  })
  .readonly() satisfies JsonSchema;
