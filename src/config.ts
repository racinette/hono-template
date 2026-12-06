/**
 * What the project decides and a deployment may decide otherwise, none of it secret: a file of `configs/`
 * for each environment, `configs/local.json`, read by this schema as a program starts.
 */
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
    proxies: z
      .number()
      .int()
      .min(0)
      .describe(
        'How many proxies are in front of the API, each of which says in X-Forwarded-For where it was asked from: 0 where it is asked directly. It is what a middleware knows a caller by, so one too many lets a caller say any address.',
      ),
    origins: z
      .union([
        z.literal('*'),
        z
          .array(
            z.string().refine((url) => URL.parse(url)?.origin === url, {
              error:
                'An origin is a scheme, a host and a port where it has one, and nothing after.',
            }),
          )
          .readonly(),
      ])
      .describe(
        'The origins whose pages may ask the API, each as a browser says it, https://app.example.com, or "*" for those of any: right only while no cookie says who asks.',
      ),
  })
  .readonly()
  .describe('How the API is served.');

const metricsSchema = z
  .strictObject({
    host: z.string().min(1).describe('The address the metrics are served on.'),
    port: z
      .number()
      .int()
      .min(0)
      .max(65535)
      .describe(
        'The port they are served on, at /metrics: another than the API’s, so that who may ask the API need not be who may read them. 0 is any that is free.',
      ),
  })
  .readonly()
  .describe(
    'How the program’s metrics are served, for Prometheus or what reads as it does.',
  );

const databaseSchema = z
  .strictObject({
    pool: z.number().int().positive().describe('Connections held at most.'),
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
    asksPerMinute: z
      .number()
      .int()
      .positive()
      .describe(
        'How many requests are answered from one address in a minute, and of one caller.',
      ),
    callerSeconds: z
      .number()
      .int()
      .positive()
      .describe(
        'How long whose a key is is kept, and so how long a key that is taken back still lets its caller on.',
      ),
    lockSeconds: z
      .number()
      .int()
      .positive()
      .describe(
        'How long a lock is held at most, after which it is let go, whatever holds it.',
      ),
  })
  .readonly()
  .describe('How the cache is asked.');

const postersSchema = z
  .strictObject({
    directory: z
      .string()
      .min(1)
      .describe(
        'The directory the posters are files of, which is made where it is not there.',
      ),
  })
  .readonly()
  .describe('Where the posters are kept.');

export const configSchema = z
  .strictObject({
    logLevel: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .describe('The least of what is logged.'),
    http: httpSchema,
    metrics: metricsSchema,
    database: databaseSchema,
    reviews: reviewsSchema,
    cache: cacheSchema,
    posters: postersSchema,
  })
  .readonly()
  .describe('The settings of one environment.');
