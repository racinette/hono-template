/** The types of what the API stands on, which a program makes once, gives it, and closes. */
import type { Logger } from 'pino';
import type { Cache } from './clients/cache/types.ts';
import type { Reviews } from './clients/reviews/types.ts';
import type { Pool, Reader, Writer } from './database/types.ts';

/** A client of each service the API asks, by the name a handler has it by. */
export type Clients = {
  readonly cache: Cache;
  readonly reviews: Reviews;
};

/** A handler's, whatever its method: the log, and the clients, which only a program closes. */
type Shared = {
  readonly log: Logger;
} & { readonly [Name in keyof Clients]: Omit<Clients[Name], 'close'> };

/** What a handler is given: a GET the database as the role that only reads, and the others as the one that writes rows. */
export type Context<Db extends Reader> = Shared & { readonly db: Pool<Db> };

/** What the API is given, to give each handler its own of it. */
export type Dependencies = Shared & {
  readonly reader: Pool<Reader>;
  readonly writer: Pool<Writer>;
};
