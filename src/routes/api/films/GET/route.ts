import { reply } from '#src/lib/http/reply.js';
import { GET } from '#src/methods.js';
import { filmsPage } from './queries.js';
import { answerSchema, querySchema } from './schema.js';

export const route = GET({
  summary: 'The films, by title',
  description: 'Every film, a page at a time.',
  query: querySchema,
  answers: { 200: answerSchema },
  handle: async ({ db }, { query }) => reply(200, await filmsPage(db, query)),
});
