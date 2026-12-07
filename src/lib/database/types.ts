/** The types of a connection, as a program has it and as a query is given it, whatever the tables are. */
import type { IsolationLevel, Kysely } from 'kysely';

/** A connection as a program has it, with all it can do. */
export type Database<Tables> = Kysely<Tables>;

/**
 * What a query is given, the pool or a transaction alike: it reads and writes rows, and never the schema.
 */
export type Db<Tables> = Pick<
  Database<Tables>,
  | 'selectFrom'
  | 'selectNoFrom'
  | 'with'
  | 'withRecursive'
  | 'insertInto'
  | 'updateTable'
  | 'deleteFrom'
  | 'mergeInto'
>;

/** A pool as a handler has it, which opens a transaction too. */
export type Pool<Db> = Db & {
  readonly transaction: () => Opening<Db>;
  /** A transaction that whoever starts it ends: for what holds one around something it does not run itself. */
  readonly startTransaction: () => Starting<Db>;
};

/** A transaction about to be started, and held until whoever started it ends it. */
export interface Starting<Db> extends Isolated<Starting<Db>> {
  readonly execute: () => Promise<Held<Db>>;
}

/** A transaction that is open until it is told how it ends. */
export type Held<Db> = Db & {
  /** Keeps what was done in it. */
  readonly commit: () => { readonly execute: () => Promise<void> };
  /** Undoes what was done in it. */
  readonly rollback: () => { readonly execute: () => Promise<void> };
};

/**
 * A transaction about to be opened. It is done where the callback of `execute` ends, and undone where it
 * throws. Reads that must agree are in one of `repeatable read` and `read only`, which is a snapshot.
 */
export interface Opening<Db> extends Isolated<Opening<Db>> {
  readonly execute: <T>(callback: (tx: Db) => Promise<T>) => Promise<T>;
}

/** How a transaction reads what others keep while it is open, and whether it may write. */
type Isolated<Next> = {
  readonly setIsolationLevel: (level: IsolationLevel) => Next;
  readonly setAccessMode: (mode: 'read only' | 'read write') => Next;
};
