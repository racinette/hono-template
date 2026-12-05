/**
 * What a handler is given, for a unit test: the database of `pglite.ts`, a log that keeps its lines, and the
 * clients the test has of its own. A client it has none of fails where the handler asks it, so no endpoint
 * asks a service its test does not know of.
 */
import { pino } from 'pino';
import type { Database, Reader, Writer } from '../../src/database/types.js';
import type { Context, Dependencies } from '../../src/types.js';
import { emptyDatabase } from './pglite.js';

type Line = {
  readonly level: number;
  readonly msg: string;
  readonly err?: { readonly message: string };
};

export type Given = {
  /** What a GET's handler is given. */
  readonly reading: Context<Reader>;
  /** What any other handler is given. */
  readonly writing: Context<Writer>;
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

/** What is given, and for any other name a client that is not there. */
const withClients = <Given extends object>(given: Given): Given =>
  new Proxy(given, {
    get: (target, name, receiver) =>
      typeof name === 'symbol' || name in target
        ? (Reflect.get(target, name, receiver) as unknown)
        : none(name),
  });

/** With the database migrated and empty; `own` are the clients the handler may ask, each by its name. */
export async function context(
  own: Partial<Context<Reader>> = {},
): Promise<Given> {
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
  const given = withClients({ db, log, ...own }) as unknown as Context<Writer>;
  const dependencies = {
    log,
    ...own,
    db,
    mostBodyBytes: 100_000,
  } as unknown as Dependencies;
  return { reading: given, writing: given, dependencies, db, logged };
}

const whole = {
  url: new URL('http://localhost/'),
  headers: new Headers(),
  path: '/',
  params: {},
  query: {},
  body: null,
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
