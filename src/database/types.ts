/**
 * The types of the database: the connection, as a program has it and as a query is given it, and the
 * database's domains, each its own brand over the value `pg` returns, so that one cannot be given where
 * another belongs.
 */
import type * as lib from '#src/lib/database/types.js';
import type { DB } from './types.gen.js';

export type { DB };
export type { Held, Opening, Pool } from '#src/lib/database/types.js';

/** A connection as a program has it, with all it can do. */
export type Database = lib.Database<DB>;

/** What a query is given, the pool or a transaction alike: it reads and writes rows, and never the schema. */
export type Db = lib.Db<DB>;

declare const brand: unique symbol;
type Brand<T, Name extends string> = T & { readonly [brand]: Name };

/** A name as a URL has it: lower case, with dashes, and a hundred characters at most. */
export type Slug = Brand<string, 'slug'>;
