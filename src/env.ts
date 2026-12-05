/**
 * What the machine sets, in environment variables: where each service is and who the program is to it, which
 * no repository holds, and which of `configs/` the program runs by. Each program has a schema of its own in
 * `envs/`, and everything else that is set is in `configs/`.
 */
import { z } from 'zod';

/** The name of a file of `configs/`: `local` is `configs/local.json`. Every program has it as `ENVIRONMENT`. */
export const environmentSchema = z
  .string()
  .regex(/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/)
  .default('local');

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
