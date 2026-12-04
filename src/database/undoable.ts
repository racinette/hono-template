import type { Opening, Reader } from './types.ts';

/** What a transaction is undone with, thrown through it and caught here. */
class Undone<Given> extends Error {
  readonly given: Given;

  constructor(given: Given) {
    super('The transaction was undone, as it was told to be.');
    this.given = given;
  }
}

/**
 * A transaction that may be undone after a part of it, and still say why: where its callback ends with
 * `return undo(why)` nothing of it was done, and `why` is what comes back. Otherwise it is as one of
 * `execute`, undone also where the callback throws.
 */
export async function undoable<Db extends Reader, Done>(
  opening: Opening<Db>,
  callback: (
    tx: Db,
    undo: <const Given>(given: Given) => Undone<Given>,
  ) => Promise<Done>,
): Promise<Done extends Undone<infer Given> ? Given : Done> {
  type Back = Done extends Undone<infer Given> ? Given : Done;
  try {
    return await opening.execute(async (tx) => {
      const done = await callback(tx, (given) => new Undone(given));
      if (done instanceof Undone) throw done;
      return done as Back;
    });
  } catch (error) {
    if (error instanceof Undone) return error.given as Back;
    throw error;
  }
}
