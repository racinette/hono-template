import { z } from 'zod';
import { canonicalUrl } from './canonical.ts';
import { reply } from './reply.ts';
import type {
  Answers,
  Before,
  Declaration,
  Endpoint,
  JsonSchema,
  Method,
  Reply,
  UrlSchema,
} from './types.ts';

/** What any GET may be answered with instead of being handled. */
const moves = { 301: null };

const moved = (location: string): Reply<typeof moves> =>
  reply(301, null, {
    Location: location,
    'Cache-Control': 'public, max-age=86400',
  });

/**
 * The functions a project declares its endpoints with, one for each method and typed for what the method has.
 * A GET's handler is given `Reading`, and any other's `Writing`.
 *
 * Everything that is handled goes through `before` first, where the project has one: it is where who may ask
 * is checked, by the request's headers, and what it answers whoever may not is said in `also`.
 *
 * A cache may keep the answer of a GET and asks each time whether it still holds, by its ETag, unless the
 * handler says otherwise; that of another method is never kept. A GET whose URL writes a parameter another way
 * than its schema is moved to the one that does (301), so each answer has one URL.
 */
export function methods<
  Reading extends object,
  Writing extends object,
  Also extends Answers = Answers,
>({ also, before }: Before<Reading | Writing, Also> = {}) {
  const endpoint = <
    Verb extends Method,
    Given extends Reading | Writing,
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
    {
      handle,
      params,
      ...described
    }: Declaration<Given, Params, Statuses, Asked>,
  ): Endpoint<Verb, Given> => ({
    ...described,
    method,
    params: params ?? z.object({}),
    query: query ?? z.strictObject({}),
    body: body ?? null,
    also: { ...also },
    handle: async (context, request): Promise<Reply<Answers>> => {
      const { params, query, body } = request;
      const instead: Reply<Answers> | undefined = await before?.(
        context,
        request,
      );
      // As their own schemas read them, which the server knows only as some endpoint's.
      const answer: Reply<Answers> =
        instead ??
        (await handle(context, {
          ...({ query, body } as unknown as Asked),
          params: params as z.output<Params>,
        }));
      const headers =
        method === 'GET'
          ? { 'Cache-Control': 'no-cache', ...answer.headers }
          : { ...answer.headers, 'Cache-Control': 'no-store' };
      return { ...answer, headers };
    },
  });

  return {
    /** Declares a GET, which has a query where it declares one, and no body. */
    GET: <
      Params extends z.ZodObject & UrlSchema,
      Query extends z.ZodObject & UrlSchema,
      Statuses extends Answers,
    >({
      query,
      ...declared
    }: Declaration<
      Reading,
      Params,
      Statuses,
      { readonly query: z.output<Query> }
    > & {
      /** Left out where it has none. */
      readonly query?: Query;
    }): Endpoint<'GET', Reading> => {
      const any = endpoint('GET', { ...(query && { query }) }, declared);
      return {
        ...any,
        also: { ...any.also, ...moves },
        handle: async (context, request): Promise<Reply<Answers>> => {
          const location = canonicalUrl(request, any);
          return location === null
            ? any.handle(context, request)
            : moved(location);
        },
      };
    },
    /** Declares a POST, which has a body where it declares one. */
    POST: <
      Params extends z.ZodObject & UrlSchema,
      Statuses extends Answers,
      Body extends JsonSchema | null = null,
    >({
      body,
      ...declared
    }: Declaration<
      Writing,
      Params,
      Statuses,
      { readonly body: Body extends JsonSchema ? z.output<Body> : null }
    > & { readonly body?: Body }): Endpoint<'POST', Writing> =>
      endpoint('POST', { body: body ?? undefined }, declared),
    /** Declares a PUT, which always has a body. */
    PUT: <
      Params extends z.ZodObject & UrlSchema,
      Statuses extends Answers,
      Body extends JsonSchema,
    >({
      body,
      ...declared
    }: Declaration<
      Writing,
      Params,
      Statuses,
      { readonly body: z.output<Body> }
    > & {
      readonly body: Body;
    }): Endpoint<'PUT', Writing> => endpoint('PUT', { body }, declared),
    /** Declares a PATCH, which always has a body. */
    PATCH: <
      Params extends z.ZodObject & UrlSchema,
      Statuses extends Answers,
      Body extends JsonSchema,
    >({
      body,
      ...declared
    }: Declaration<
      Writing,
      Params,
      Statuses,
      { readonly body: z.output<Body> }
    > & {
      readonly body: Body;
    }): Endpoint<'PATCH', Writing> => endpoint('PATCH', { body }, declared),
    /** Declares a DELETE, which has no body. */
    DELETE: <Params extends z.ZodObject & UrlSchema, Statuses extends Answers>(
      declared: Declaration<Writing, Params, Statuses>,
    ): Endpoint<'DELETE', Writing> => endpoint('DELETE', {}, declared),
  };
}
