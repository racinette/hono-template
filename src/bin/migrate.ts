/** Runs the migrations not yet run, as the role that owns the database: `npm run migrate`. */
import { connect } from '#src/lib/database/connect.ts';
import { migrate } from '#src/lib/database/migrate.ts';
import { configSchema } from '#src/config.ts';
import { configOf } from '#src/lib/settings/config.ts';
import { envOf } from '#src/lib/settings/env.ts';
import { migrateEnvSchema } from '#src/envs/migrate.ts';
import { logger } from '#src/lib/programs/log.ts';

const env = envOf(migrateEnvSchema, process.env);
const log = logger(configOf(configSchema, env.ENVIRONMENT).logLevel);
const db = connect(env.OWNER_DATABASE_URL, { log, max: 1 });
try {
  const ran = await migrate(db);
  log.info(
    { ran },
    ran.length === 0 ? 'The database is at the latest migration.' : 'Migrated.',
  );
} finally {
  await db.destroy();
}
