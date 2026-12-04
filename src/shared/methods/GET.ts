import type { z } from 'zod';
import type { Reader } from '#src/database/types.ts';
import { canonicalUrl } from '#src/http/canonical.ts';
import { reply } from '#src/http/reply.ts';
import type { Answers, Endpoint, Reply, UrlSchema } from '#src/http/types.ts';
import type { Context } from '#src/types.ts';
import { endpoint } from './endpoint.ts';
import type { Declared } from './types.ts';

/** What any GET may be answered with instead of being handled. */
const always = { 301: null };

const moved = (location: string): Reply<typeof always> =>
  reply(301, null, {
    Location: location,
    'Cache-Control': 'public, max-age=86400',
  });

/**
 * Declares a GET, whose database is connected as the role that only reads. Before it is handled, a URL that
 * writes a parameter another way than its schema is moved to the one that does (301), so each answer has one
 * URL.
 */
export function GET<
  Params extends z.ZodObject & UrlSchema,
  Query extends z.ZodObject & UrlSchema,
  Statuses extends Answers,
>({
  query,
  ...declared
}: Declared<Reader, Params, Statuses, { readonly query: z.output<Query> }> & {
  /** Left out where it has none. */
  readonly query?: Query;
}): Endpoint<'GET', Context<Reader>> {
  const any = endpoint('GET', { ...(query && { query }) }, declared);
  return {
    ...any,
    also: always,
    handle: async (context, request): Promise<Reply<Answers>> => {
      const location = canonicalUrl(request, any);
      return location === null ? any.handle(context, request) : moved(location);
    },
  };
}
