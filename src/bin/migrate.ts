/** Runs the migrations not yet run, as the role that owns the database: `npm run migrate`. */
import { connect } from '#src/database/connect.ts';
import { migrate } from '#src/database/migrate.ts';
import { configOf, migrateConfigSchema } from './shared/config.ts';
import { logger } from './shared/log.ts';

const config = configOf(migrateConfigSchema, process.env);
const log = logger(config.LOG_LEVEL);
const db = connect(config.WRITER_DATABASE_URL, { log, max: 1 });
try {
  const ran = await migrate(db);
  log.info(
    { ran },
    ran.length === 0 ? 'The database is at the latest migration.' : 'Migrated.',
  );
} finally {
  await db.destroy();
}
