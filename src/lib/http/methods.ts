import { z } from 'zod';
import { canonicalUrl } from './canonical.js';
import { reply } from './reply.js';
import type {
  Answers,
  Body,
  Declaration,
  Endpoint,
  JsonSchema,
  Method,
  Middleware,
  Reply,
  UrlSchema,
  With,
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
 * `through` gives the same functions for endpoints whose requests go through a middleware first: what it adds
 * to the context their handlers have, and what it answers by itself they declare beside their own. One after
 * another is one inside the other, in that order, so a project has a set for each kind of endpoint it has:
 *
 *     const open = methods<Context<Reader>, Context<Writer>>();
 *     export const { GET, POST, PUT, PATCH, DELETE } = open.through(limited).through(signedIn);
 *
 * A cache may keep the answer of a GET and asks each time whether it still holds, by its ETag, unless the
 * handler says otherwise; that of another method is never kept. A GET whose URL writes a parameter another way
 * than its schema is moved to the one that does (301), so each answer has one URL.
 *
 * Each endpoint is typed by what it declares: its handler, called as `route.handle(context, request)`, is given
 * what its schemas read, and answers with one of its statuses, or a GET with its 301. What its middlewares
 * do is no part of it.
 */
export const methods = <
  Reading extends object,
  Writing extends object,
>(): Methods<Reading, Writing, Reading, Writing> => behind([], {});

/**
 * The methods of a set, and `through`, which gives those of the set one middleware further in: said by name,
 * as each is made of the other.
 */
type Methods<
  BaseReading,
  BaseWriting,
  Reading extends object,
  Writing extends object,
> = ReturnType<typeof verbs<BaseReading, BaseWriting, Reading, Writing>> & {
  /**
   * The same, for endpoints whose requests go through the middleware after those of this set: their handlers
   * have what it adds, and they declare what it answers by itself.
   */
  readonly through: <Adds extends object, Own extends Answers>(
    next: Middleware<Reading | Writing, Adds, Own>,
  ) => Methods<
    BaseReading,
    BaseWriting,
    With<Reading, Adds>,
    With<Writing, Adds>
  >;
};

/** The methods of endpoints behind these middlewares, which answer with `also` by themselves. */
function behind<
  BaseReading,
  BaseWriting,
  Reading extends object,
  Writing extends object,
>(
  through: readonly Middleware<never>[],
  also: Answers,
): Methods<BaseReading, BaseWriting, Reading, Writing> {
  return {
    ...verbs<BaseReading, BaseWriting, Reading, Writing>(through, also),
    through: (next) => {
      for (const status of Object.keys(next.answers))
        if (status in also)
          throw new Error(
            `Two middlewares of a set answer with the status ${status}: one of them does, or they share one middleware that does.`,
          );
      return behind([...through, next], { ...also, ...next.answers });
    },
  };
}

/** A function for each method, which declares an endpoint behind these middlewares. */
function verbs<
  BaseReading,
  BaseWriting,
  Reading extends object,
  Writing extends object,
>(through: readonly Middleware<never>[], also: Answers) {
  const endpoint = <
    Verb extends Method,
    Given extends Reading | Writing,
    Params extends z.ZodObject & UrlSchema,
    Query extends z.ZodObject & UrlSchema,
    Taken extends JsonSchema | null,
    Statuses extends Answers,
    Base,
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
  ): Endpoint<Verb, Given, Params, Query, Taken, Statuses, never, Base> => ({
    ...described,
    method,
    params: params ?? z.object({}),
    query: schemas.query ?? z.strictObject({}),
    body: schemas.body,
    also,
    through,
    handle: async (context, request) => {
      const { params, query, body } = request;
      const answer = await handle(context, { query, body, params });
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
      Reply<typeof moves>,
      BaseReading
    > => {
      const any = endpoint<
        'GET',
        Reading,
        Params,
        Query,
        null,
        Statuses,
        BaseReading
      >('GET', { query, body: null }, declared);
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
      never,
      BaseWriting
    > =>
      endpoint<'POST', Writing, Params, None, Taken, Statuses, BaseWriting>(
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
    }): Endpoint<
      'PUT',
      Writing,
      Params,
      None,
      Taken,
      Statuses,
      never,
      BaseWriting
    > =>
      endpoint<'PUT', Writing, Params, None, Taken, Statuses, BaseWriting>(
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
      never,
      BaseWriting
    > =>
      endpoint<'PATCH', Writing, Params, None, Taken, Statuses, BaseWriting>(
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
    ): Endpoint<
      'DELETE',
      Writing,
      Params,
      None,
      null,
      Statuses,
      never,
      BaseWriting
    > =>
      endpoint<'DELETE', Writing, Params, None, null, Statuses, BaseWriting>(
        'DELETE',
        { query: undefined, body: null },
        declared,
      ),
  };
}
