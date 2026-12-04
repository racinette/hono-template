/**
 * The types of the database: the connection, as a program has it and as a query is given it, and the
 * database's domains, each its own brand over the value `pg` returns, so that one cannot be given where
 * another belongs.
 */
import type { IsolationLevel, Kysely } from 'kysely';
import type { DB } from './types.gen.ts';

/** A connection as a program has it, with all it can do. */
export type Database = Kysely<DB>;

/**
 * What a query that reads is given, the pool or a transaction alike. A write does not compile with it, but for
 * one inside a `with`, which the role refuses.
 */
export type Reader = Pick<
  Database,
  'selectFrom' | 'selectNoFrom' | 'with' | 'withRecursive'
>;

/** What a query that writes is given, the pool or a transaction alike: it writes rows, and never the schema. */
export type Writer = Reader &
  Pick<Database, 'insertInto' | 'updateTable' | 'deleteFrom' | 'mergeInto'>;

/** A pool as a handler has it, which opens a transaction too. */
export type Pool<Db extends Reader> = Db & {
  readonly transaction: () => Opening<Db>;
};

/**
 * A transaction about to be opened. It is done where the callback of `execute` ends, and undone where it
 * throws. Reads that must agree are in one of `repeatable read` and `read only`, which is a snapshot.
 */
export type Opening<Db extends Reader> = {
  readonly setIsolationLevel: (level: IsolationLevel) => Opening<Db>;
  readonly setAccessMode: (mode: 'read only' | 'read write') => Opening<Db>;
  readonly execute: <T>(callback: (tx: Db) => Promise<T>) => Promise<T>;
};

declare const brand: unique symbol;
type Brand<T, Name extends string> = T & { readonly [brand]: Name };

/** A name as a URL has it: lower case, with dashes, and a hundred characters at most. */
export type Slug = Brand<string, 'slug'>;
