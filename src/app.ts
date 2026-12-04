/** The HTTP API: the routes over the database, as the library serves them, with what is this API's alone. */
import type { OpenAPIHono } from '@hono/zod-openapi';
import { z } from 'zod';
import type { Logger } from 'pino';
import type { Database } from './database/connect.ts';
import { reply } from './http/endpoint.ts';
import { answering, server } from './http/server.ts';
import { routes } from './routes.gen.ts';
import {
  badRequestSchema,
  internalSchema,
  notFoundSchema,
} from './shared/schemas/errors.ts';

export function api(options: {
  readonly db: Database;
  readonly log: Logger;
}): OpenAPIHono {
  const { db, log } = options;
  return server({
    info: {
      title: 'hono-template',
      version: '0.1.0',
      description: 'A cinema’s films, and when they are shown.',
    },
    routes,
    given: { database: db },
    unreadable: answering({ 400: badRequestSchema }, (error: z.ZodError) =>
      reply(
        400,
        { error: 'badRequest', message: z.prettifyError(error) },
        { 'Cache-Control': 'no-store' },
      ),
    ),
    unknownPath: answering({ 404: notFoundSchema }, () =>
      reply(
        404,
        { error: 'notFound', message: 'No such route.' },
        { 'Cache-Control': 'no-store' },
      ),
    ),
    thrown: answering({ 500: internalSchema }, () =>
      reply(
        500,
        { error: 'internal', message: 'The server failed to answer.' },
        { 'Cache-Control': 'no-store' },
      ),
    ),
    headers: [],
    log,
  });
}
