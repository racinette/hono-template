import { z } from 'zod';
import { canonicalUrl } from './canonical.js';
import { reply } from './reply.js';
import type {
  Answers,
  Before,
  Body,
  Declaration,
  Endpoint,
  JsonSchema,
  Method,
  Reply,
  UrlSchema,
} from './types.js';

/** What any GET may be answered with instead of being handled. */
const moves = { 301: null };

const moved = (location: string): Reply<typeof moves> =>
  reply(301, null, {
    Location: location,
    'Cache-Control': 'public, max-age=86400',
  });

/** The parameters of a path that has none, and the query of an endpoint that declares none: no field at all. */
type None = z.ZodObject<{ readonly [name: string]: never }, z.core.$strict>;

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
 *
 * Each endpoint is typed by what it declares: its handler, called as `route.handle(context, request)`, is given
 * what its schemas read, and answers with one of its statuses, or with one of `also`, or a GET with its 301.
 */
export function methods<
  Reading extends object,
  Writing extends object,
  // eslint-disable-next-line @typescript-eslint/no-generated-empty-object-type -- No status at all, where nothing comes before the endpoints: so none is among what a handler answers.
  Also extends Answers = Record<never, never>,
>({ also, before }: Before<Reading | Writing, Also> = {}) {
  const endpoint = <
    Verb extends Method,
    Given extends Reading | Writing,
    Params extends z.ZodObject & UrlSchema,
    Query extends z.ZodObject & UrlSchema,
    Taken extends JsonSchema | null,
    Statuses extends Answers,
  >(
    method: Verb,
    schemas: {
      readonly query: (z.ZodObject & UrlSchema) | undefined;
      readonly body: JsonSchema | null;
    },
    {
      handle,
      params,
      ...described
    }: Declaration<
      Given,
      Params,
      Statuses,
      { readonly query: z.output<Query>; readonly body: Body<Taken> }
    >,
  ): Endpoint<Verb, Given, Params, Query, Taken, Statuses, Reply<Also>> => ({
    ...described,
    method,
    params: params ?? z.object({}),
    query: schemas.query ?? z.strictObject({}),
    body: schemas.body,
    also: { ...also },
    handle: async (context, request) => {
      const { params, query, body } = request;
      const answer =
        (await before?.(context, request)) ??
        (await handle(context, { query, body, params }));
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
      Statuses extends Answers,
      Params extends z.ZodObject & UrlSchema = None,
      Query extends z.ZodObject & UrlSchema = None,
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
    }): Endpoint<
      'GET',
      Reading,
      Params,
      Query,
      null,
      Statuses,
      Reply<Also> | Reply<typeof moves>
    > => {
      const any = endpoint<'GET', Reading, Params, Query, null, Statuses>(
        'GET',
        { query, body: null },
        declared,
      );
      return {
        ...any,
        also: { ...any.also, ...moves },
        handle: async (context, request) => {
          const location = canonicalUrl(request, any);
          return location === null
            ? any.handle(context, request)
            : moved(location);
        },
      };
    },
    /** Declares a POST, which has a body where it declares one. */
    POST: <
      Statuses extends Answers,
      Params extends z.ZodObject & UrlSchema = None,
      Taken extends JsonSchema | null = null,
    >({
      body,
      ...declared
    }: Declaration<
      Writing,
      Params,
      Statuses,
      { readonly body: Body<Taken> }
    > & { readonly body?: Taken }): Endpoint<
      'POST',
      Writing,
      Params,
      None,
      Taken,
      Statuses,
      Reply<Also>
    > =>
      endpoint<'POST', Writing, Params, None, Taken, Statuses>(
        'POST',
        { query: undefined, body: body ?? null },
        declared,
      ),
    /** Declares a PUT, which always has a body. */
    PUT: <
      Statuses extends Answers,
      Taken extends JsonSchema,
      Params extends z.ZodObject & UrlSchema = None,
    >({
      body,
      ...declared
    }: Declaration<
      Writing,
      Params,
      Statuses,
      { readonly body: Body<Taken> }
    > & {
      readonly body: Taken;
    }): Endpoint<'PUT', Writing, Params, None, Taken, Statuses, Reply<Also>> =>
      endpoint<'PUT', Writing, Params, None, Taken, Statuses>(
        'PUT',
        { query: undefined, body },
        declared,
      ),
    /** Declares a PATCH, which always has a body. */
    PATCH: <
      Statuses extends Answers,
      Taken extends JsonSchema,
      Params extends z.ZodObject & UrlSchema = None,
    >({
      body,
      ...declared
    }: Declaration<
      Writing,
      Params,
      Statuses,
      { readonly body: Body<Taken> }
    > & {
      readonly body: Taken;
    }): Endpoint<
      'PATCH',
      Writing,
      Params,
      None,
      Taken,
      Statuses,
      Reply<Also>
    > =>
      endpoint<'PATCH', Writing, Params, None, Taken, Statuses>(
        'PATCH',
        { query: undefined, body },
        declared,
      ),
    /** Declares a DELETE, which has no body. */
    DELETE: <
      Statuses extends Answers,
      Params extends z.ZodObject & UrlSchema = None,
    >(
      declared: Declaration<Writing, Params, Statuses>,
    ): Endpoint<'DELETE', Writing, Params, None, null, Statuses, Reply<Also>> =>
      endpoint<'DELETE', Writing, Params, None, null, Statuses>(
        'DELETE',
        { query: undefined, body: null },
        declared,
      ),
  };
}
