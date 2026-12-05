/** Runs the migrations not yet run, as a user that may change the database's schema: `npm run migrate`. */
import { connect } from '#src/lib/database/connect.js';
import { migrate } from '#src/lib/database/migrate.js';
import { configSchema } from '#src/config.js';
import { configOf } from '#src/lib/settings/config.js';
import { envOf } from '#src/lib/settings/env.js';
import { migrateEnvSchema } from '#src/envs/migrate.js';
import { crashing } from '#src/lib/programs/crashing.js';
import { logger } from '#src/lib/programs/log.js';

const env = envOf(migrateEnvSchema, process.env);
const log = logger(configOf(configSchema, env.ENVIRONMENT).logLevel);
crashing(log);
const db = connect(env.DATABASE_URL, { log, max: 1 });
try {
  const ran = await migrate(db);
  log.info(
    { ran },
    ran.length === 0 ? 'The database is at the latest migration.' : 'Migrated.',
  );
} finally {
  await db.destroy();
}
