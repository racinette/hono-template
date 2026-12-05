import { reply } from '#src/lib/http/reply.js';
import { open } from '#src/methods.js';
import { answerSchema } from './schema.js';

export const route = open.GET({
  summary: 'Whether the API runs',
  description:
    'A 200 says that the program answers, and nothing of its database or the services it asks: `/api/status` says that of the database. It is for what restarts a program that no longer answers, which one waiting for its database is not. No cache keeps it.',
  answers: { 200: answerSchema },
  handle: () =>
    Promise.resolve(
      reply(200, { alive: true }, { 'Cache-Control': 'no-store' }),
    ),
});
