import { z } from 'zod';
import { canonicalUrl } from './canonical.js';
import { reply } from './reply.js';
import type {
  Answers,
  Body,
  Declaration,
  Endpoint,
  JsonSchema,
  Streamed,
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
 * Each handler is given `Given`.
 *
 * `through` gives the same functions for endpoints whose requests go through a middleware first: what it adds
 * to the context their handlers have, and takes out of it, and what it answers by itself they declare beside their own. One after
 * another is one inside the other, in that order, so a project has a set for each kind of endpoint it has:
 *
 *     const open = methods<Context>();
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
export const methods = <Given extends object>(): Methods<Given, Given> =>
  behind([], {});

/**
 * The methods of a set, and `through`, which gives those of the set one middleware further in: said by name,
 * as each is made of the other.
 */
type Methods<Base, Given extends object> = ReturnType<
  typeof verbs<Base, Given>
> & {
  /**
   * The same, for endpoints whose requests go through the middleware after those of this set: their handlers
   * have what it adds and not what it removes, and they declare what it answers by itself.
   */
  readonly through: <
    Adds extends object,
    Own extends Answers,
    Removes extends PropertyKey = never,
  >(
    next: Middleware<Given, Adds, Own, Removes>,
  ) => Methods<Base, With<Given, Adds, Removes>>;
};

/** The methods of endpoints behind these middlewares, which answer with `also` by themselves. */
function behind<Base, Given extends object>(
  through: readonly Middleware<never>[],
  also: Answers,
): Methods<Base, Given> {
  return {
    ...verbs<Base, Given>(through, also),
    through: (next) => {
      // One status has one schema: a middleware that is gone through twice has, and two that answer by one schema.
      for (const [status, schema] of Object.entries(next.answers))
        if (status in also && also[Number(status)] !== schema)
          throw new Error(
            `Two middlewares of a set answer with the status ${status}, each by its own schema: one of them does, or both by one schema.`,
          );
      return behind([...through, next], { ...also, ...next.answers });
    },
  };
}

/** A function for each method, which declares an endpoint behind these middlewares. */
function verbs<Base, Context extends object>(
  through: readonly Middleware<never>[],
  also: Answers,
) {
  const endpoint = <
    Verb extends Method,
    Given extends Context,
    Params extends z.ZodObject & UrlSchema,
    Query extends z.ZodObject & UrlSchema,
    Taken extends JsonSchema | Streamed | null,
    Statuses extends Answers,
    From,
  >(
    method: Verb,
    schemas: {
      readonly query: (z.ZodObject & UrlSchema) | undefined;
      readonly body: JsonSchema | Streamed | null;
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
  ): Endpoint<Verb, Given, Params, Query, Taken, Statuses, never, From> => ({
    ...described,
    method,
    params: params ?? z.object({}),
    query: schemas.query ?? z.strictObject({}),
    body: schemas.body,
    also,
    through,
    handle: async (context, request) => {
      const { params, query, body, signal } = request;
      const answer = await handle(context, { query, body, params, signal });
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
      Context,
      Params,
      Statuses,
      { readonly query: z.output<Query> }
    > & {
      /** Left out where it has none. */
      readonly query?: Query;
    }): Endpoint<
      'GET',
      Context,
      Params,
      Query,
      null,
      Statuses,
      Reply<typeof moves>,
      Base
    > => {
      const any = endpoint<'GET', Context, Params, Query, null, Statuses, Base>(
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
      Taken extends JsonSchema | Streamed | null = null,
    >({
      body,
      ...declared
    }: Declaration<
      Context,
      Params,
      Statuses,
      { readonly body: Body<Taken> }
    > & { readonly body?: Taken }): Endpoint<
      'POST',
      Context,
      Params,
      None,
      Taken,
      Statuses,
      never,
      Base
    > =>
      endpoint<'POST', Context, Params, None, Taken, Statuses, Base>(
        'POST',
        { query: undefined, body: body ?? null },
        declared,
      ),
    /** Declares a PUT, which always has a body. */
    PUT: <
      Statuses extends Answers,
      Taken extends JsonSchema | Streamed,
      Params extends z.ZodObject & UrlSchema = None,
    >({
      body,
      ...declared
    }: Declaration<
      Context,
      Params,
      Statuses,
      { readonly body: Body<Taken> }
    > & {
      readonly body: Taken;
    }): Endpoint<'PUT', Context, Params, None, Taken, Statuses, never, Base> =>
      endpoint<'PUT', Context, Params, None, Taken, Statuses, Base>(
        'PUT',
        { query: undefined, body },
        declared,
      ),
    /** Declares a PATCH, which always has a body. */
    PATCH: <
      Statuses extends Answers,
      Taken extends JsonSchema | Streamed,
      Params extends z.ZodObject & UrlSchema = None,
    >({
      body,
      ...declared
    }: Declaration<
      Context,
      Params,
      Statuses,
      { readonly body: Body<Taken> }
    > & {
      readonly body: Taken;
    }): Endpoint<
      'PATCH',
      Context,
      Params,
      None,
      Taken,
      Statuses,
      never,
      Base
    > =>
      endpoint<'PATCH', Context, Params, None, Taken, Statuses, Base>(
        'PATCH',
        { query: undefined, body },
        declared,
      ),
    /** Declares a DELETE, which has no body. */
    DELETE: <
      Statuses extends Answers,
      Params extends z.ZodObject & UrlSchema = None,
    >(
      declared: Declaration<Context, Params, Statuses>,
    ): Endpoint<'DELETE', Context, Params, None, null, Statuses, never, Base> =>
      endpoint<'DELETE', Context, Params, None, null, Statuses, Base>(
        'DELETE',
        { query: undefined, body: null },
        declared,
      ),
  };
}
