import { z } from 'zod';
import type { Reader } from '#src/database/types.ts';
import type {
  Answers,
  Endpoint,
  JsonSchema,
  Method,
  Reply,
  UrlSchema,
} from '#src/http/types.ts';
import type { Context } from '#src/types.ts';
import type { Declared } from './types.ts';

/**
 * What the methods have in common. A cache may keep the answer of a GET and asks each time whether it still
 * holds, by its ETag, unless `handle` says otherwise; that of another method is never kept.
 *
 * Everything that is handled goes through here, so this is where a project checks who may ask, by the request's
 * headers and before `handle`, and says in `also` what it answers whoever may not.
 */
export const endpoint = <
  Verb extends Method,
  Db extends Reader,
  Params extends z.ZodObject & UrlSchema,
  Statuses extends Answers,
  Asked extends object,
>(
  method: Verb,
  {
    query,
    body,
  }: {
    readonly query?: z.ZodObject & UrlSchema;
    readonly body?: JsonSchema | undefined;
  },
  { handle, params, ...described }: Declared<Db, Params, Statuses, Asked>,
): Endpoint<Verb, Context<Db>> => ({
  ...described,
  method,
  params: params ?? z.object({}),
  query: query ?? z.strictObject({}),
  body: body ?? null,
  handle: async (context, { params, query, body }): Promise<Reply<Answers>> => {
    // As their own schemas read them, which the server knows only as some endpoint's.
    const answer: Reply<Answers> = await handle(context, {
      ...({ query, body } as unknown as Asked),
      params: params as z.output<Params>,
    });
    const headers =
      method === 'GET'
        ? { 'Cache-Control': 'no-cache', ...answer.headers }
        : { ...answer.headers, 'Cache-Control': 'no-store' };
    return { ...answer, headers };
  },
});
