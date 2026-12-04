import { reply } from '#src/http/reply.ts';
import { page } from '#src/http/page.ts';
import { GET } from '#src/shared/methods/GET.ts';
import { filmsWithActors } from './queries.ts';
import { answerSchema, querySchema } from './schema.ts';

export const route = GET({
  summary: 'The films, by title',
  description:
    'Every film, so many to a page as `limit` says. `next`, as `after`, is the page that follows, null after the last.',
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
