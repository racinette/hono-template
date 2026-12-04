import { z } from 'zod';
import type { Database } from '#src/database/connect.ts';
import { canonicalUrl } from '#src/http/canonical.ts';
import { reply } from '#src/http/endpoint.ts';
import type { Answers, Endpoint, Reply } from '#src/http/endpoint.ts';
import type { UrlSchema } from '#src/http/schemas.ts';

/** What any endpoint may be answered with instead of being read. */
const always = { 301: null };

const moved = (location: string): Reply<typeof always> =>
  reply(301, null, {
    Location: location,
    'Cache-Control': 'public, max-age=86400',
  });

/**
 * Declares an endpoint of this API. Before it is read, a URL that writes a parameter another way than its
 * schema is moved to the one that does (301), so each answer has one URL. It is read in one read-only
 * snapshot, so what its queries say agrees, whatever is written meanwhile. A cache may keep what it
 * answers and asks each time whether it still holds, by its ETag, unless `read` says otherwise.
 */
export function endpoint<
  Params extends z.ZodObject & UrlSchema,
  Query extends z.ZodObject & UrlSchema,
  Declared extends Answers,
>(declared: {
  readonly summary: string;
  readonly description: string;
  /** Neither for an endpoint without any. */
  readonly params?: Params;
  readonly query?: Query;
  readonly answers: Declared;
  readonly read: (request: {
    readonly db: Database;
    readonly params: z.output<Params>;
    readonly query: z.output<Query>;
  }) => Promise<Reply<Declared>>;
}): Endpoint<{ readonly database: Database }> {
  const none = z.object({});
  const { read, params = none, query = none, ...described } = declared;
  const endpoint = { ...described, params, query };
  return {
    ...endpoint,
    also: always,
    read: async ({ database, ...request }): Promise<Reply<Answers>> => {
      const location = canonicalUrl(request, endpoint);
      if (location !== null) return moved(location);
      // As their own schemas read them, which the server knows only as some endpoint's.
      const params = request.params as z.output<Params>;
      const query = request.query as z.output<Query>;
      const answer: Reply<Answers> = await database
        .transaction()
        .setIsolationLevel('repeatable read')
        .setAccessMode('read only')
        .execute((db) => read({ db, params, query }));
      return {
        ...answer,
        headers: { 'Cache-Control': 'no-cache', ...answer.headers },
      };
    },
  };
}
