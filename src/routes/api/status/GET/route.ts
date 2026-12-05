import { reply } from '#src/lib/http/reply.js';
import { open } from '#src/methods.js';
import { clock } from './queries.js';
import { answerSchema } from './schema.js';

export const route = open.GET({
  summary: 'Whether the API answers',
  description:
    'The time by the database’s clock, so a 200 says that the API and its database answer, for whatever watches them. No cache keeps it.',
  answers: { 200: answerSchema },
  handle: async ({ db }) =>
    reply(200, await clock(db), { 'Cache-Control': 'no-store' }),
});
