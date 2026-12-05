import { promises as fs } from 'node:fs';
import path from 'node:path';
import { sql } from 'kysely';
import type { Kysely } from 'kysely';
import { Migrator } from 'kysely/migration';
import type { Migration, MigrationProvider } from 'kysely/migration';

/** The migrations: the plain .sql files of migrations/, in the order of their names. */
export const MIGRATIONS = path.resolve(
  import.meta.dirname,
  '../../../migrations',
);

const sqlFiles = (folder: string): MigrationProvider => ({
  getMigrations: async () => {
    const files = (await fs.readdir(folder))
      .filter((name) => name.endsWith('.sql'))
      .sort();
    const migrations: Record<string, Migration> = {};
    for (const file of files) {
      const text = await fs.readFile(path.join(folder, file), 'utf8');
      migrations[path.basename(file, '.sql')] = {
        up: async (db) => {
          await sql.raw(text).execute(db);
        },
      };
    }
    return migrations;
  },
});

/** Runs every migration not yet run, each in the migrator's transaction; throws on the first that fails. */
export async function migrate<D>(
  db: Kysely<D>,
  folder = MIGRATIONS,
): Promise<readonly string[]> {
  const migrator = new Migrator({ db, provider: sqlFiles(folder) });
  const { error, results } = await migrator.migrateToLatest();
  if (error !== undefined)
    throw error instanceof Error
      ? error
      : new Error('A migration failed.', { cause: error });
  return (results ?? [])
    .filter((result) => result.status === 'Success')
    .map((result) => result.migrationName);
}
