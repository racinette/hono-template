import { reply } from '#src/lib/http/reply.js';
import { page } from '#src/lib/http/page.js';
import { GET } from '#src/methods.js';
import { filmsWithActors } from './queries.js';
import { answerSchema, querySchema } from './schema.js';

export const route = GET({
  summary: 'The films, by title',
  description: 'Every film, a page at a time.',
  query: querySchema,
  answers: { 200: answerSchema },
  handle: async ({ db }, { query: { after, limit } }) => {
    const { rows, next } = await page(db, filmsWithActors(db), {
      order: ['title', 'film'],
      after,
      limit,
    });
    return reply(200, { films: rows, next });
  },
});
