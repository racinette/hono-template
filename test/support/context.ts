/**
 * What a handler or a middleware is given, for a unit test: the database of `pglite.ts`, a log that keeps its lines, and the
 * clients the test has of its own, each with the methods the test says. A client it has none of fails where
 * the handler asks it, and so does a method the test left out, so no endpoint asks of a service what its test
 * does not know of.
 */
import { pino } from 'pino';
import type { Database } from '../../src/database/types.js';
import type { Arrived, Decoded } from '../../src/lib/http/types.js';
import type { Context, Dependencies } from '../../src/types.js';
import { emptyDatabase } from './pglite.js';

type Line = {
  readonly level: number;
  readonly msg: string;
  readonly err?: { readonly message: string };
};

export type Given<Added extends object = object> = {
  /** What a handler is given, or a middleware. */
  readonly context: Context & Added;
  /** What the API is given, where a test is of all of it: the clients the test has, and no other. */
  readonly dependencies: Dependencies;
  /** The database, to put rows in and to read what was written. */
  readonly db: Database;
  /** What was logged, of warnings and worse. */
  readonly logged: readonly Line[];
};

/** A client the test has none of: whatever is asked of it throws. */
const none = (name: string): object =>
  new Proxy(
    {},
    {
      get: (_, method) => (): never => {
        throw new Error(
          `The handler asked ${name}.${String(method)}(), and the test gave context() no ${name}.`,
        );
      },
    },
  );

/** What is given, and for any other name what is not there: a client, or a method of one. */
const withClients = <Given extends object>(given: Given): Given =>
  new Proxy(given, {
    get: (target, name, receiver) => {
      if (typeof name === 'symbol') return Reflect.get(target, name, receiver);
      if (!(name in target)) return none(name);
      const own = Reflect.get(target, name, receiver) as unknown;
      // A client is a plain object of the test's: the database and the log are of classes.
      return typeof own === 'object' &&
        own !== null &&
        Object.getPrototypeOf(own) === Object.prototype
        ? new Proxy(own, {
            get: (client, method, self) =>
              typeof method === 'symbol' || method in client
                ? (Reflect.get(client, method, self) as unknown)
                : (Reflect.get(none(name), method) as unknown),
          })
        : own;
    },
  });

/** What a test says of the context: of each part, what the handler asks of it. */
type Own = {
  readonly [Name in keyof Context]?: Partial<Context[Name]>;
};

/**
 * With the database migrated and empty; `own` are the clients the handler may ask, each by its name, with
 * the methods it may ask of it, and what
 * the middlewares it is behind add to its context, which here is the test's to say: `context({ user: ANN })`.
 */
export async function context<Added extends object = object>(
  own: Own & Added = {} as Added,
): Promise<Given<Added>> {
  const db = await emptyDatabase();
  const logged: Line[] = [];
  const log = pino(
    { level: 'warn' },
    {
      write: (line: string) => {
        logged.push(JSON.parse(line) as Line);
      },
    },
  );
  const given = withClients({ db, log, ...own }) as unknown as Context & Added;
  const dependencies = {
    log,
    ...own,
    db,
    mostBodyBytes: 100_000,
    proxies: 0,
    origins: '*',
  } as unknown as Dependencies;
  return { context: given, dependencies, db, logged };
}

const whole = {
  url: new URL('http://localhost/'),
  headers: new Headers(),
  path: '/',
  params: {},
  query: {},
  body: null,
  // Whoever asked waits for the answer, unless the test says they have gone.
  signal: new AbortController().signal,
};

/**
 * A request as a handler is given it, read already: the parts the test says, each as the handler takes it, and
 * of the others none, so a part the handler reads and the test leaves out does not compile.
 */
export function asked(): typeof whole;
export function asked<const Parts extends object>(
  parts: Parts,
): Omit<typeof whole, keyof Parts> & Parts;
export function asked(parts: object = {}) {
  return { ...whole, ...parts };
}

const there: Arrived = {
  method: 'GET',
  url: new URL('http://localhost/'),
  headers: new Headers(),
  path: '/',
  params: {},
  address: '192.0.2.1',
  body: () => Promise.resolve(new Uint8Array()),
};

/** A request as a middleware is given it, as it arrived: the parts the test says, and of the others none. */
export const arrived = (
  parts: Partial<Omit<Arrived, 'headers'>> & {
    readonly headers?: Readonly<Record<string, string>>;
  } = {},
): Arrived => ({ ...there, ...parts, headers: new Headers(parts.headers) });

/**
 * A request as a `decoded: true` middleware is given it, with its path and query parameters read already:
 * the parts the test says, and of the others none.
 */
export function decoded<
  const Params extends object = object,
  const Query extends object = object,
>(
  parts: Partial<Omit<Arrived, 'headers' | 'params'>> & {
    readonly headers?: Readonly<Record<string, string>>;
    readonly params?: Params;
    readonly query?: Query;
  } = {},
): Decoded<Params, Query> {
  const { params = {} as Params, query = {} as Query, ...rest } = parts;
  return { ...arrived(rest), params, query };
}
