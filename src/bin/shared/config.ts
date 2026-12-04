/**
 * The programs' configuration: environment variables, checked by zod when a program starts. Nothing
 * else reads the environment.
 */
import { z } from 'zod';

const logLevel = z
  .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
  .default('info');

/** The migrations': `npm run migrate`. */
export const migrateConfigSchema = z.object({
  /** The connection of the role that owns the database. */
  WRITER_DATABASE_URL: z.url(),
  LOG_LEVEL: logLevel,
});

/** The API's: `npm run serve`. */
export const serveConfigSchema = z.object({
  /** The read-only role's connection: the API reads, and nothing else. */
  READER_DATABASE_URL: z.url(),
  /** Connections to the database the API holds at most. */
  READER_POOL: z.coerce.number().int().positive().default(10),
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
