import { z } from 'zod';
import type { Database, Reader } from '#src/database/connect.ts';
import { readIn } from '#src/database/transactions.ts';
import { canonicalUrl } from '#src/http/canonical.ts';
import { reply } from '#src/http/endpoint.ts';
import type { Answers, Endpoint, Reply } from '#src/http/endpoint.ts';
import type { UrlSchema } from '#src/http/schemas.ts';

/** What any GET may be answered with instead of being read. */
const always = { 301: null };

const moved = (location: string): Reply<typeof always> =>
  reply(301, null, {
    Location: location,
    'Cache-Control': 'public, max-age=86400',
  });

/**
 * Declares a GET. Before it is read, a URL that writes a parameter another way than its schema is moved to
 * the one that does (301), so each answer has one URL. It is read in one read-only snapshot, as the role
 * that only reads. A cache may keep what it answers and asks each time whether it still holds, by its ETag,
 * unless `read` says otherwise.
 */
export function get<
  Params extends z.ZodObject & UrlSchema,
  Query extends z.ZodObject & UrlSchema,
  Declared extends Answers,
>(declared: {
  readonly summary: string;
  readonly description: string;
  /** Neither for a GET without any. */
  readonly params?: Params;
  readonly query?: Query;
  readonly answers: Declared;
  readonly read: (request: {
    readonly db: Reader;
    readonly params: z.output<Params>;
    readonly query: z.output<Query>;
  }) => Promise<Reply<Declared>>;
}): Endpoint<'GET', { readonly reader: Database }> {
  const none = z.object({});
  const { read, params = none, query = none, ...described } = declared;
  return {
    ...described,
    method: 'GET',
    params,
    query,
    body: null,
    also: always,
    answer: async ({ reader, ...request }): Promise<Reply<Answers>> => {
      const location = canonicalUrl(request, { params, query });
      if (location !== null) return moved(location);
      const answer: Reply<Answers> = await readIn(reader, (db) =>
        read({
          db,
          // As their own schemas read them, which the server knows only as some endpoint's.
          params: request.params as z.output<Params>,
          query: request.query as z.output<Query>,
        }),
      );
      return {
        ...answer,
        headers: { 'Cache-Control': 'no-cache', ...answer.headers },
      };
    },
  };
}
