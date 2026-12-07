/**
 * Gives the database of this machine the schema anew, `npm run db:reset`: the database is made afresh, and
 * what `database.config.ts` names is run on it, from the first file, as the tests have it. So nothing of what
 * was there is left, whatever made it: an extension that keeps schemas of its own is back by the migrations'
 * `CREATE EXTENSION`, as on any new database. It is for development alone, and refuses a database that is not
 * on this machine: what runs migrations on a database that is kept, one after another, is the tool of the
 * project's choice, and no part of this.
 *
 * The schema is made in a database of another name, which takes the place of the first once it has all of
 * it: a schema that does not run leaves the database as it was. What is connected to the first then is cut
 * off, as `npm run serve` is, and connects again to the new one.
 */
import pg from 'pg';
import source from '../database.config.js';
import { schemaOf } from './schema.js';

const url = process.env.DATABASE_URL ?? '';
const named = URL.canParse(url) ? new URL(url) : undefined;
const host = named?.hostname ?? '';
if (
  named === undefined ||
  !['127.0.0.1', 'localhost', '[::1]'].includes(host)
) {
  process.stderr.write(
    `DATABASE_URL names ${host === '' ? 'no database' : host}: npm run db:reset is for a database of this machine, as envs/serve.env names it.\n`,
  );
  process.exit(1);
}

/** A database of the server, by its name, as the user of DATABASE_URL. */
const on = (database: string) => {
  const there = new URL(named);
  there.pathname = `/${encodeURIComponent(database)}`;
  return new pg.Client({ connectionString: String(there) });
};
/** Each by itself: what makes or drops a database is in no transaction, and several in one query are in one. */
const asked = async (client: pg.Client, ...texts: string[]) => {
  await client.connect();
  try {
    for (const text of texts) await client.query(text);
  } finally {
    await client.end();
  }
};
const ident = (name: string) => `"${name.replaceAll('"', '""')}"`;

const name = decodeURIComponent(named.pathname.slice(1));
const anew = `${name}_anew`;
/** The server's own database, which is there to be connected to while the others are made and dropped. */
const server = () => on('postgres');
await asked(
  server(),
  `DROP DATABASE IF EXISTS ${ident(anew)} WITH (FORCE)`,
  `CREATE DATABASE ${ident(anew)}`,
);
try {
  await asked(on(anew), await schemaOf(source, 'postgres'));
} catch (error) {
  await asked(server(), `DROP DATABASE ${ident(anew)} WITH (FORCE)`);
  throw error;
}
await asked(
  server(),
  `DROP DATABASE IF EXISTS ${ident(name)} WITH (FORCE)`,
  `ALTER DATABASE ${ident(anew)} RENAME TO ${ident(name)}`,
);
process.stdout.write(
  `The database ${name} of ${host} has the schema, and no row.\n`,
);
