import { z } from 'zod';
import { canonicalUrl } from './canonical.js';
import { reply } from './reply.js';
import type {
  Answers,
  AnyMiddleware,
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

/** The optional keys of an object type. */
type OptionalKeys<T> = {
  [K in keyof T]-?: object extends Pick<T, K> ? K : never;
}[keyof T];

/**
 * Lets optional keys also hold `undefined`, matching what Zod's `.optional()` produces under
 * `exactOptionalPropertyTypes` whether a middleware writes `cursor?: T` or `cursor?: T | undefined`.
 */
type Relaxed<T> = {
  readonly [K in Exclude<keyof T, OptionalKeys<T>>]: T[K];
} & {
  readonly [K in OptionalKeys<T>]?: T[K] | undefined;
};

/**
 * Requires `params` or `query` when a decoded middleware of this set reads fields of it, and checks that
 * every field it reads (including optional ones) is declared on the schema with a compatible decoded type.
 */
type RequiredUrl<
  Name extends 'params' | 'query',
  Schema extends z.ZodObject & UrlSchema,
  Needed extends object,
> = [keyof Needed] extends [never]
  ? { readonly [K in Name]?: Schema }
  : {
      readonly [K in Name]: Schema &
        (z.output<Schema> extends Relaxed<Needed>
          ? keyof Needed extends keyof z.output<Schema>
            ? unknown
            : never
          : never);
    };

/** Refuses methods that have no query when a decoded middleware of this set reads fields of the query. */
type WithoutQuery<NeedQuery extends object> = [keyof NeedQuery] extends [never]
  ? unknown
  : never;

/**
 * The methods of a set, and `through`, which gives those of the set one middleware further in: said by name,
 * as each is made of the other.
 */
type Methods<
  Base,
  Given extends object,
  NeedParams extends object = object,
  NeedQuery extends object = object,
> = ReturnType<typeof verbs<Base, Given, NeedParams, NeedQuery>> & {
  /**
   * The same, for endpoints whose requests go through the middleware after those of this set: their handlers
   * have what it adds and not what it removes, they declare what it answers by itself, and where it is
   * `decoded: true` their schemas must declare the parameters it reads.
   */
  readonly through: <
    Adds extends object,
    Own extends Answers,
    Removes extends PropertyKey = never,
    MoreParams extends object = object,
    MoreQuery extends object = object,
    Read extends boolean = boolean,
  >(
    next: Middleware<Given, Adds, Own, Removes, MoreParams, MoreQuery, Read>,
  ) => Methods<
    Base,
    With<Given, Adds, Removes>,
    NeedParams & MoreParams,
    NeedQuery & MoreQuery
  >;
};

/** The methods of endpoints behind these middlewares, which answer with `also` by themselves. */
function behind<
  Base,
  Given extends object,
  NeedParams extends object = object,
  NeedQuery extends object = object,
>(
  through: readonly AnyMiddleware[],
  also: Answers,
): Methods<Base, Given, NeedParams, NeedQuery> {
  return {
    ...verbs<Base, Given, NeedParams, NeedQuery>(through, also),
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
function verbs<
  Base,
  Context extends object,
  NeedParams extends object = object,
  NeedQuery extends object = object,
>(through: readonly AnyMiddleware[], also: Answers) {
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
      readonly params: (z.ZodObject & UrlSchema) | undefined;
      readonly query: (z.ZodObject & UrlSchema) | undefined;
      readonly body: JsonSchema | Streamed | null;
    },
    {
      handle,
      ...described
    }: Omit<
      Declaration<
        Given,
        Params,
        Statuses,
        { readonly query: z.output<Query>; readonly body: Body<Taken> }
      >,
      'params'
    >,
  ): Endpoint<Verb, Given, Params, Query, Taken, Statuses, never, From> => ({
    ...described,
    method,
    params: schemas.params ?? z.object({}),
    query: schemas.query ?? z.strictObject({}),
    body: schemas.body,
    also,
    through,
    handle: (context, { params, query, body, signal }) =>
      handle(context, { query, body, params, signal }),
  });

  return {
    /** Declares a GET, which has a query where it declares one, and no body. */
    GET: <
      Statuses extends Answers,
      Params extends z.ZodObject & UrlSchema = None,
      Query extends z.ZodObject & UrlSchema = None,
    >({
      params,
      query,
      ...declared
    }: Declaration<
      Context,
      Params,
      Statuses,
      { readonly query: z.output<Query> }
    > &
      RequiredUrl<'params', Params, NeedParams> &
      RequiredUrl<'query', Query, NeedQuery>): Endpoint<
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
        { params, query, body: null },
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
      params,
      body,
      ...declared
    }: Declaration<
      Context,
      Params,
      Statuses,
      { readonly body: Body<Taken> }
    > & { readonly body?: Taken } & RequiredUrl<'params', Params, NeedParams> &
      WithoutQuery<NeedQuery>): Endpoint<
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
        { params, query: undefined, body: body ?? null },
        declared,
      ),
    /** Declares a PUT, which always has a body. */
    PUT: <
      Statuses extends Answers,
      Taken extends JsonSchema | Streamed,
      Params extends z.ZodObject & UrlSchema = None,
    >({
      params,
      body,
      ...declared
    }: Declaration<
      Context,
      Params,
      Statuses,
      { readonly body: Body<Taken> }
    > & {
      readonly body: Taken;
    } & RequiredUrl<'params', Params, NeedParams> &
      WithoutQuery<NeedQuery>): Endpoint<
      'PUT',
      Context,
      Params,
      None,
      Taken,
      Statuses,
      never,
      Base
    > =>
      endpoint<'PUT', Context, Params, None, Taken, Statuses, Base>(
        'PUT',
        { params, query: undefined, body },
        declared,
      ),
    /** Declares a PATCH, which always has a body. */
    PATCH: <
      Statuses extends Answers,
      Taken extends JsonSchema | Streamed,
      Params extends z.ZodObject & UrlSchema = None,
    >({
      params,
      body,
      ...declared
    }: Declaration<
      Context,
      Params,
      Statuses,
      { readonly body: Body<Taken> }
    > & {
      readonly body: Taken;
    } & RequiredUrl<'params', Params, NeedParams> &
      WithoutQuery<NeedQuery>): Endpoint<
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
        { params, query: undefined, body },
        declared,
      ),
    /** Declares a DELETE, which has no body. */
    DELETE: <
      Statuses extends Answers,
      Params extends z.ZodObject & UrlSchema = None,
    >({
      params,
      ...declared
    }: Declaration<Context, Params, Statuses> &
      RequiredUrl<'params', Params, NeedParams> &
      WithoutQuery<NeedQuery>): Endpoint<
      'DELETE',
      Context,
      Params,
      None,
      null,
      Statuses,
      never,
      Base
    > =>
      endpoint<'DELETE', Context, Params, None, null, Statuses, Base>(
        'DELETE',
        { params, query: undefined, body: null },
        declared,
      ),
  };
}
