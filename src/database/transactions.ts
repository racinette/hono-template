import type { Database, Reader, Writer } from './connect.ts';

/** Reads in one read-only snapshot, so what its queries say agrees, whatever is written meanwhile. */
export const readIn = <T>(
  database: Database,
  read: (db: Reader) => Promise<T>,
): Promise<T> =>
  database
    .transaction()
    .setIsolationLevel('repeatable read')
    .setAccessMode('read only')
    .execute(read);

/**
 * Writes in one transaction. It is undone where `write` throws, and where what it gives back is a refusal.
 * Where the database is lost while it commits, this throws, and the write may have happened or not.
 */
export async function writeIn<T>(
  database: Database,
  write: (db: Writer) => Promise<T>,
  isRefusal: (given: T) => boolean,
): Promise<T> {
  let refused: { readonly given: T } | undefined;
  try {
    return await database.transaction().execute(async (db) => {
      const given = await write(db);
      if (!isRefusal(given)) return given;
      refused = { given };
      throw new Error('The write is refused, and its transaction undone.');
    });
  } catch (error) {
    if (refused !== undefined) return refused.given;
    throw error;
  }
}
