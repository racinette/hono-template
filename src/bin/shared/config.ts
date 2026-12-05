/**
 * The programs' configuration: environment variables, checked by zod when a program starts. Nothing
 * else reads the environment.
 */
import { z } from 'zod';

const logLevel = z
  .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
  .default('info');

const pool = z.coerce.number().int().positive().default(10);

/** The migrations': `npm run migrate`. */
export const migrateConfigSchema = z.object({
  /** The connection of the role that owns the database, and may change its schema. */
  OWNER_DATABASE_URL: z.url(),
  LOG_LEVEL: logLevel,
});

/** The API's: `npm run serve`. */
export const serveConfigSchema = z.object({
  /** The connection of the role that only reads, for every GET. */
  READER_DATABASE_URL: z.url(),
  /** The connection of the role that writes rows, for every other method. */
  WRITER_DATABASE_URL: z.url(),
  /** Connections to the database held at most, of each. */
  READER_POOL: pool,
  WRITER_POOL: pool,
  /** How long a request waits for the database to say anything, in milliseconds; while it is away, one fails at once. */
  DATABASE_SILENCE_MS: z.coerce.number().int().positive().default(15_000),
  /** The origin of the service that knows what the critics say. */
  REVIEWS_URL: z.url(),
  /** The Redis that keeps for a while what the critics said. */
  CACHE_URL: z.url(),
  HTTP_HOST: z.string().min(1).default('127.0.0.1'),
  HTTP_PORT: z.coerce.number().int().min(0).max(65535).default(8797),
  LOG_LEVEL: logLevel,
});

/** What an environment sets, as a program's schema reads it. */
export function configOf<Config extends z.ZodType>(
  schema: Config,
  environment: Readonly<Record<string, string | undefined>>,
): z.output<Config> {
  const { data, error } = schema.safeParse(environment);
  if (error !== undefined)
    throw new Error(`The configuration is invalid:\n${z.prettifyError(error)}`);
  return data;
}
