import { z } from 'zod';
import { cursorOf } from '#src/http/cursor.ts';
import type { JsonSchema, UrlSchema } from '#src/http/schemas.ts';
import { slugSchema } from '#src/shared/schemas/stored.ts';

/** A film's place in the list, which is by title, and by name among films of one title. */
const cursorSchema = cursorOf(
  z.object({ title: z.string(), film: slugSchema }),
);

export const filmsQuerySchema = z.object({
  after: cursorSchema.optional(),
  limit: z.coerce.number<string>().int().min(1).max(100).optional(),
}) satisfies UrlSchema;

/** A page of the films. `next`, as `after`, is the page that follows; null where this is the last. */
export const filmsSchema = z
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
export type Films = z.infer<typeof filmsSchema>;
