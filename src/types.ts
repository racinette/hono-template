/** The types of what the API stands on, which a program makes once, gives it, and closes. */
import type { Logger } from 'pino';
import type { Answered } from './lib/programs/types.js';
import type { z } from 'zod';
import type { Cache } from './clients/cache/types.js';
import type { Posters } from './clients/posters/types.js';
import type { Reviews } from './clients/reviews/types.js';
import type { configSchema } from './config.js';
import type { Db, Pool } from './database/types.js';
import type { serveEnvSchema } from './envs/serve.js';

/** The settings of an environment, of its file in `configs/`. */
export type Config = z.infer<typeof configSchema>;

/** What the machine sets for the API. */
export type ServeEnv = z.infer<typeof serveEnvSchema>;

/** A client of each service the API asks, by the name a handler has it by. */
export type Clients = {
  readonly cache: Cache;
  readonly posters: Posters;
  readonly reviews: Reviews;
};

/** A handler's, whatever its method: the log, and the clients, which only a program closes. */
type Shared = {
  readonly log: Logger;
} & { readonly [Name in keyof Clients]: Omit<Clients[Name], 'close'> };

/** What a handler is given, whatever its method, before what the middlewares it is behind add and take. */
export type Context = Shared & { readonly db: Pool<Db> };

/** What the API is given, to give each handler its own of it. */
export type Dependencies = Context & {
  /** Told of each request once it is answered, where the program measures them. */
  readonly answered?: (request: Answered) => void;
  /** The most bytes a body has. */
  readonly mostBodyBytes: number;
  /** How many proxies are in front, which say where a request was asked from. */
  readonly proxies: number;
  /** Says when the program is stopping, which ends what it still answers with for as long as it is listened to. */
  readonly stopped?: AbortSignal;
  /** The origins whose pages may ask, or `*` for those of any. */
  readonly origins: '*' | readonly string[];
};
