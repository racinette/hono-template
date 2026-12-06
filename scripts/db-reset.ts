/**
 * Gives the database of this machine the schema anew, `npm run db:reset`: all there is in it is taken out, and
 * what `database.config.ts` names is run on it, from the first file, as the tests have it. It is for
 * development alone, and refuses a database that is not on this machine: what runs migrations on a database
 * that is kept, one after another, is the tool of the project's choice, and no part of this.
 */
import pg from 'pg';
import source from '../database.config.js';
import { schemaOf } from './schema.js';

const url = process.env.DATABASE_URL ?? '';
const host = URL.canParse(url) ? new URL(url).hostname : '';
if (!['127.0.0.1', 'localhost', '[::1]'].includes(host)) {
  process.stderr.write(
    `DATABASE_URL names ${host === '' ? 'no database' : host}: npm run db:reset is for a database of this machine, as envs/serve.env names it.\n`,
  );
  process.exit(1);
}
const client = new pg.Client({ connectionString: url });
await client.connect();
try {
  // All of it or none: a schema that does not run leaves the database as it was.
  await client.query(`
    BEGIN;
    DO $$ DECLARE name text; BEGIN
      FOR name IN SELECT nspname FROM pg_namespace
        WHERE nspname NOT LIKE 'pg\\_%' AND nspname <> 'information_schema'
      LOOP EXECUTE format('DROP SCHEMA %I CASCADE', name); END LOOP;
    END $$;
    CREATE SCHEMA public;
    ${await schemaOf(source, 'postgres')}
    COMMIT;`);
  process.stdout.write(`The database of ${host} has the schema, and no row.\n`);
} finally {
  await client.end();
}
