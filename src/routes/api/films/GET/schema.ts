import { z } from 'zod';
import type { JsonSchema, UrlSchema } from '#src/lib/http/types.js';
import { wholeNumber } from '#src/lib/http/wholeNumber.js';
import { cursorOf } from '#src/shared/schemas/cursor.js';
import { facts, filmNameSchema } from '#src/shared/schemas/films.js';

const placeSchema = z
  .strictObject({ title: facts.title, film: filmNameSchema })
  .describe(
    'A film’s place in the list, which is by title, and by name among films of one title.',
  );
const cursorSchema = cursorOf(placeSchema);

export const querySchema = z
  .strictObject({
    after: cursorSchema
      .optional()
      .describe(
        'The `next` of a page, for the one that follows. Without it, the first.',
      ),
    limit: wholeNumber({ min: 1, max: 100 })
      .default(24)
      .describe('The most films of the page.'),
  })
  .describe('Which page it is.') satisfies UrlSchema;

const listedFilmSchema = z
  .object({
    film: filmNameSchema,
    title: facts.title,
    year: facts.year,
    actors: z
      .array(z.string())
      .readonly()
      .describe('The names of its actors, as they are billed.'),
  })
  .readonly()
  .describe('A film, as the list has it.');

export const answerSchema = z
  .object({
    films: z
      .array(listedFilmSchema)
      .readonly()
      .describe('The films of the page, by title.'),
    next: cursorSchema
      .nullable()
      .describe(
        'As `after`, the page that follows; null where this is the last.',
      ),
  })
  .readonly()
  .describe('A page of the films.') satisfies JsonSchema;
