import { reply } from '#src/http/reply.ts';
import { GET } from '#src/shared/methods/GET.ts';
import { clock } from './queries.ts';
import { answerSchema } from './schema.ts';

export const route = GET({
  summary: 'Whether the API answers',
  description:
    'The time by the database’s clock, so a 200 says that the API and its database answer, for whatever watches them. No cache keeps it.',
  answers: { 200: answerSchema },
  handle: async ({ db }) =>
    reply(200, await clock(db), { 'Cache-Control': 'no-store' }),
});
