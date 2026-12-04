import { reply } from '#src/http/endpoint.ts';
import { get } from '#src/shared/methods/get.ts';
import { clock } from './queries.ts';
import { statusSchema } from './schema.ts';

export const route = get({
  summary: 'Whether the API answers',
  description:
    'The time by the database’s clock, so a 200 says that the API and its database answer, for whatever watches them. No cache keeps it.',
  answers: { 200: statusSchema },
  read: async ({ db }) =>
    reply(200, await clock(db), { 'Cache-Control': 'no-store' }),
});
