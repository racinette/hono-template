/** The types of what the API stands on, which a program makes once, gives it, and closes. */
import type { Logger } from 'pino';
import type { Answered } from './lib/programs/types.js';
import type { z } from 'zod';
import type { Cache } from './clients/cache/types.js';
import type { Reviews } from './clients/reviews/types.js';
import type { configSchema } from './config.js';
import type { Pool, Reader, Writer } from './database/types.js';
import type { serveEnvSchema } from './envs/serve.js';

/** The settings of an environment, of its file in `configs/`. */
export type Config = z.infer<typeof configSchema>;

/** What the machine sets for the API. */
export type ServeEnv = z.infer<typeof serveEnvSchema>;

/** A client of each service the API asks, by the name a handler has it by. */
export type Clients = {
  readonly cache: Cache;
  readonly reviews: Reviews;
};

/** Whose each key is, by the key: who may write. */
export type Keys = ReadonlyMap<string, string>;

/** A handler's, whatever its method: the log, and the clients, which only a program closes. */
type Shared = {
  readonly log: Logger;
  readonly keys: Keys;
} & { readonly [Name in keyof Clients]: Omit<Clients[Name], 'close'> };

/** What a handler is given: a GET the database as what only reads, by its type, and the others as what writes rows too. */
export type Context<Db extends Reader> = Shared & { readonly db: Pool<Db> };

/** What the API is given, to give each handler its own of it. */
export type Dependencies = Shared & {
  readonly db: Pool<Writer>;
  /** Told of each request once it is answered, where the program measures them. */
  readonly answered?: (request: Answered) => void;
  /** The most bytes a body has. */
  readonly mostBodyBytes: number;
  /** How many proxies are in front, which say where a request was asked from. */
  readonly proxies: number;
};
