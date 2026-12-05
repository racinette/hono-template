/**
 * The types of the database: the connection, as a program has it and as a query is given it, and the
 * database's domains, each its own brand over the value `pg` returns, so that one cannot be given where
 * another belongs.
 */
import type * as lib from '#src/lib/database/types.js';
import type { DB } from './types.gen.js';

export type { Opening, Pool } from '#src/lib/database/types.js';

/** A connection as a program has it, with all it can do. */
export type Database = lib.Database<DB>;

/** What a query that reads is given, the pool or a transaction alike. A write does not compile with it. */
export type Reader = lib.Reader<DB>;

/** What a query that writes is given, the pool or a transaction alike: it writes rows, and never the schema. */
export type Writer = lib.Writer<DB>;

declare const brand: unique symbol;
type Brand<T, Name extends string> = T & { readonly [brand]: Name };

/** A name as a URL has it: lower case, with dashes, and a hundred characters at most. */
export type Slug = Brand<string, 'slug'>;
