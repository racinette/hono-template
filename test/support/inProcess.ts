/**
 * PostgreSQL in this process, as PGlite has it, of the version compose.yaml has: what the unit tests ask,
 * `pglite.ts`, and what `npm run db:types` reads. It declares no test, so a script may have it.
 *
 * It is one session, so nothing is done at once on it: that is an integration test's, on the database of
 * compose.yaml. What asks `db` while a transaction is open fails, and says so: it would wait for that
 * transaction for ever here, and on a pool it asks by another connection, which sees nothing the transaction
 * wrote.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { CompiledQuery, Kysely, PGliteDialect } from 'kysely';
import type { Dialect, DialectAdapter, Driver } from 'kysely';
import type { DB } from '../../src/database/types.gen.js';
import type { Database } from '../../src/database/types.js';
import source from '../../database.config.js';
import { schemaOf } from '../../scripts/schema.js';

const INT8 = 20;

/** The version of the image of compose.yaml, which the integration tests run on and a deployment is like. */
function composed(): string {
  const file = path.resolve(import.meta.dirname, '../../compose.yaml');
  const [, version] = /image: postgres:(\d+\.\d+)/.exec(
    readFileSync(file, 'utf8'),
  ) ?? [undefined, 'none'];
  return version;
}

/**
 * The driver, which refuses a connection while a transaction has the one there is: who asks then is no part
 * of the transaction, and would wait for its end, which waits for them.
 */
function alone(driver: Driver): Driver {
  let open = false;
  const own: Partial<Driver> = {
    acquireConnection: (...given) => {
      if (open)
        throw new Error(
          'The database was asked by `db` while a transaction is open: ask by the transaction itself, `tx`, as what `db` reads sees nothing the transaction wrote.',
        );
      return driver.acquireConnection(...given);
    },
    beginTransaction: async (connection, settings) => {
      await driver.beginTransaction(connection, settings);
      open = true;
      // Kysely's driver of PGlite begins each as the server's default has it, whatever it is told: so it
      // is told here how this one reads, and whether it writes, as the driver of a server is.
      const modes = [
        settings.isolationLevel && `ISOLATION LEVEL ${settings.isolationLevel}`,
        settings.accessMode,
      ].filter((mode) => mode !== undefined);
      if (modes.length > 0)
        await connection.executeQuery(
          CompiledQuery.raw(`SET TRANSACTION ${modes.join(', ')}`),
        );
    },
    commitTransaction: async (...given) => {
      open = false;
      await driver.commitTransaction(...given);
    },
    rollbackTransaction: async (...given) => {
      open = false;
      await driver.rollbackTransaction(...given);
    },
  };
  return new Proxy(driver, {
    get: (target, name) => {
      if (name in own) return Reflect.get(own, name) as unknown;
      const value = Reflect.get(target, name) as unknown;
      return typeof value === 'function'
        ? (value.bind(target) as unknown)
        : value;
    },
  });
}

/** PGlite as Kysely asks it, one asker at a time. */
function dialectOf(pglite: PGlite): Dialect {
  const dialect = new PGliteDialect({ pglite });
  return {
    // Kysely would have each asker wait for the one before; `alone` refuses instead the one that would wait
    // for ever, and PGlite itself has the others wait.
    createAdapter: () =>
      Object.create(dialect.createAdapter(), {
        supportsMultipleConnections: { value: true },
      }) as DialectAdapter,
    createDriver: () => alone(dialect.createDriver()),
    createIntrospector: (db) => dialect.createIntrospector(db),
    createQueryCompiler: () => dialect.createQueryCompiler(),
  };
}

/** A database with nothing in it. */
export async function start(): Promise<{
  readonly pglite: PGlite;
  readonly db: Database;
}> {
  // A bigint is one here too, alone and in an array, as src/lib/database/connect.ts has it of `pg`.
  const pglite = await PGlite.create({ parsers: { [INT8]: BigInt } });
  const { rows } = await pglite.query<{ server_version: string }>(
    'SHOW server_version',
  );
  const version = rows[0]?.server_version;
  if (version !== composed())
    throw new Error(
      `The unit tests run on PostgreSQL ${String(version)} and compose.yaml has ${composed()}: change the version of @electric-sql/pglite and the image together, as espalier/compose.yaml.mjs lists them.`,
    );
  return {
    pglite,
    db: new Kysely<DB>({ dialect: dialectOf(pglite) }),
  };
}

let read: Promise<string> | undefined;

/** The schema as `database.config.ts` has it for this engine, read once. */
export const schema = (): Promise<string> =>
  (read ??= schemaOf(source, 'pglite'));

/** Takes out all there is, and gives the database the schema anew. */
export async function migrated(pglite: PGlite): Promise<void> {
  await pglite.exec(`
    DO $$ DECLARE name text; BEGIN
      FOR name IN SELECT nspname FROM pg_namespace
        WHERE nspname NOT LIKE 'pg\\_%' AND nspname <> 'information_schema'
      LOOP EXECUTE format('DROP SCHEMA %I CASCADE', name); END LOOP;
    END $$;
    CREATE SCHEMA public;
    ${await schema()}`);
}

/**
 * A database of its own with every migration run, for what is no test and reads what the migrations make:
 * `npm run db:types`. Whoever asks for it closes it.
 */
export async function migratedDatabase(): Promise<{
  readonly db: Database;
  readonly close: () => Promise<void>;
}> {
  const { pglite, db } = await start();
  await migrated(pglite);
  return { db, close: () => pglite.close() };
}
