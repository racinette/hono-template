import { reply } from '#src/http/endpoint.ts';
import { page } from '#src/http/page.ts';
import { endpoint } from '#src/shared/functions/endpoint.ts';
import { filmsWithActors } from './queries.ts';
import { filmsQuerySchema, filmsSchema } from './schema.ts';

export const route = endpoint({
  summary: 'The films, by title',
  description:
    'Every film, 24 to a page unless `limit` says. `next`, as `after`, is the page that follows, null after the last.',
  query: filmsQuerySchema,
  answers: { 200: filmsSchema },
  read: async ({ db, query: { after, limit = 24 } }) => {
    const { rows, next } = await page(db, filmsWithActors(db), {
      order: ['title', 'film'],
      after,
      limit,
    });
    return reply(200, { films: rows, next });
  },
});
