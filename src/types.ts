/** The types of what the API stands on, which a program makes once, gives it, and closes. */
import type { Logger } from 'pino';
import type { Reviews } from './clients/reviews/types.ts';
import type { Pool, Reader, Writer } from './database/types.ts';

/** A handler's, whatever its method: the log, and a client of each service the API asks. */
type Shared = {
  readonly log: Logger;
  readonly reviews: Reviews;
};

/** What a handler is given: a GET the database as the role that only reads, and the others as the one that writes rows. */
export type Context<Db extends Reader> = Shared & { readonly db: Pool<Db> };

/** What the API is given, to give each handler its own of it. */
export type Dependencies = Shared & {
  readonly reader: Pool<Reader>;
  readonly writer: Pool<Writer>;
};
