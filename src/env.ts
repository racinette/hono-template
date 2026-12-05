/**
 * What the machine sets, in environment variables: where each service is and who the program is to it, which
 * no repository holds, and which of `configs/` the program runs by. Everything else is in that file.
 */
import { z } from 'zod';

/** The name of a file of `configs/`: `local` is `configs/local.json`. */
const environment = z
  .string()
  .regex(/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/)
  .default('local');

/** The migrations': `npm run migrate`. */
export const migrateEnvSchema = z.object({
  ENVIRONMENT: environment,
  /** The connection of the role that owns the database, and may change its schema. */
  OWNER_DATABASE_URL: z.url(),
});

/** The API's: `npm run serve`. */
export const serveEnvSchema = z.object({
  ENVIRONMENT: environment,
  /** The connection of the role that only reads, for every GET. */
  READER_DATABASE_URL: z.url(),
  /** The connection of the role that writes rows, for every other method. */
  WRITER_DATABASE_URL: z.url(),
  /** The origin of the service that knows what the critics say. */
  REVIEWS_URL: z.url(),
  /** The Redis that keeps for a while what the critics said. */
  CACHE_URL: z.url(),
});

/** What the environment sets, as a program's schema reads it. */
export function envOf<Env extends z.ZodType>(
  schema: Env,
  environment: Readonly<Record<string, string | undefined>>,
): z.output<Env> {
  const { data, error } = schema.safeParse(environment);
  if (error !== undefined)
    throw new Error(`The environment is invalid:\n${z.prettifyError(error)}`);
  return data;
}
