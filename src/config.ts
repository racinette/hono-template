/**
 * What the project decides and a deployment may decide otherwise, none of it secret: a file of `configs/`
 * for each environment, `configs/local.json`, read by this schema as a program starts.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { z } from 'zod';

const httpSchema = z
  .strictObject({
    host: z.string().min(1).describe('The address the API listens on.'),
    port: z
      .number()
      .int()
      .min(0)
      .max(65535)
      .describe('The port it listens on; 0 is any that is free.'),
    mostBodyBytes: z
      .number()
      .int()
      .positive()
      .describe('The most bytes a body has. A longer one is refused.'),
  })
  .readonly()
  .describe('How the API is served.');

const databaseSchema = z
  .strictObject({
    readerPool: z
      .number()
      .int()
      .positive()
      .describe('Connections held at most as the role that only reads.'),
    writerPool: z
      .number()
      .int()
      .positive()
      .describe('Connections held at most as the role that writes rows.'),
    silenceMs: z
      .number()
      .int()
      .positive()
      .describe(
        'How long a request waits for the database to say anything, in milliseconds.',
      ),
  })
  .readonly()
  .describe('How the database is asked.');

const reviewsSchema = z
  .strictObject({
    timeoutMs: z
      .number()
      .int()
      .positive()
      .describe('How long an answer is waited for, in milliseconds.'),
  })
  .readonly()
  .describe('How the service that has the reviews is asked.');

const cacheSchema = z
  .strictObject({
    timeoutMs: z
      .number()
      .int()
      .positive()
      .describe('How long an answer is waited for, in milliseconds.'),
    keptSeconds: z
      .number()
      .int()
      .positive()
      .describe('How long what the critics said is kept.'),
  })
  .readonly()
  .describe('How the cache is asked.');

export const configSchema = z
  .strictObject({
    logLevel: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .describe('The least of what is logged.'),
    http: httpSchema,
    database: databaseSchema,
    reviews: reviewsSchema,
    cache: cacheSchema,
  })
  .readonly()
  .describe('The settings of one environment.');

/** The settings of an environment, of its file in `configs/`. */
export function configOf(environment: string): z.output<typeof configSchema> {
  const file = `configs/${environment}.json`;
  const root = path.resolve(import.meta.dirname, '..');
  let text;
  try {
    text = readFileSync(path.join(root, file), 'utf8');
  } catch (error) {
    throw new Error(`There is no ${file}.`, { cause: error });
  }
  const { data, error } = configSchema.safeParse(JSON.parse(text));
  if (error !== undefined)
    throw new Error(`${file} is invalid:\n${z.prettifyError(error)}`);
  return data;
}
