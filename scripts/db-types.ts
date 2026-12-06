/**
 * Generates src/database/types.gen.ts, the database's types for Kysely, of the tables `database.config.ts` names, from the migrations it names: they are run on
 * a PostgreSQL in this process, PGlite, of the version compose.yaml has, which kysely-codegen then reads. A column of a domain has the type
 * src/database/types.ts exports under the domain's name in Pascal case, and a bigint is a `bigint`,
 * as src/lib/database/connect.ts reads it. With `--check` it writes nothing and fails when the committed
 * file differs from what it would write. It needs no service.
 */
import source from '../database.config.js';
import { testDatabase } from '../test/support/database.js';
import { migratedDatabase } from '../test/support/inProcess.js';
import { engineOf } from './schema.js';
import { typesOf } from './database-types.js';
import { generated } from './generated.js';

// On the engine the unit tests run on: PostgreSQL in this process, or a database of its own on the server.
const onServer =
  engineOf(source) === 'postgres' ? await testDatabase() : undefined;
const database = onServer
  ? { db: onServer.db, close: onServer.drop }
  : await migratedDatabase();
try {
  const code = await typesOf(database.db, source.tables);
  await generated('src/database/types.gen.ts', 'db:types', code);
} finally {
  await database.close();
}
