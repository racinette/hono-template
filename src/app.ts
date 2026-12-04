/** The HTTP API: the routes over the database, as the library serves them, with what is this API's alone. */
import type { OpenAPIHono } from '@hono/zod-openapi';
import { z } from 'zod';
import type { Logger } from 'pino';
import type { Database } from './database/connect.ts';
import { reply } from './http/endpoint.ts';
import { answering, server } from './http/server.ts';
import type { Routes } from './http/endpoint.ts';
import { routes as own } from './routes.gen.ts';
import {
  badRequestSchema,
  internalSchema,
  notFoundSchema,
  otherMethodSchema,
  otherTypeSchema,
  tooLargeSchema,
} from './shared/schemas/errors.ts';

/** The most bytes of a body. */
const MOST_BYTES = 100_000;
const uncached = { 'Cache-Control': 'no-store' };

export function api(options: {
  /** Connected as the role that only reads, for every GET. */
  readonly reader: Database;
  /** Connected as the role that writes rows, for every other method. */
  readonly writer: Database;
  readonly log: Logger;
  /** The project's own, where this is left out: a test may have others. */
  readonly routes?: Routes<
    { readonly reader: Database },
    { readonly writer: Database }
  >;
}): OpenAPIHono {
  const { reader, writer, log, routes = own } = options;
  return server({
    info: {
      title: 'hono-template',
      version: '0.1.0',
      description: 'A cinema’s films, and when they are shown.',
    },
    routes,
    given: { reading: { reader }, writing: { writer } },
    mostBytes: MOST_BYTES,
    unreadable: answering({ 400: badRequestSchema }, (error: z.ZodError) =>
      reply(
        400,
        { error: 'badRequest', message: z.prettifyError(error) },
        uncached,
      ),
    ),
    tooLarge: answering({ 413: tooLargeSchema }, () =>
      reply(
        413,
        {
          error: 'tooLarge',
          message: `A body has ${String(MOST_BYTES)} bytes at most.`,
        },
        uncached,
      ),
    ),
    otherType: answering({ 415: otherTypeSchema }, () =>
      reply(
        415,
        { error: 'otherType', message: 'Send the body as application/json.' },
        uncached,
      ),
    ),
    otherMethod: answering(
      { 405: otherMethodSchema },
      (methods: readonly string[]) =>
        reply(
          405,
          {
            error: 'otherMethod',
            message: `This path has ${methods.join(', ')}.`,
          },
          { ...uncached, Allow: methods.join(', ') },
        ),
    ),
    unknownPath: answering({ 404: notFoundSchema }, () =>
      reply(404, { error: 'notFound', message: 'No such route.' }, uncached),
    ),
    thrown: answering({ 500: internalSchema }, () =>
      reply(
        500,
        { error: 'internal', message: 'The server failed to answer.' },
        uncached,
      ),
    ),
    headers: [],
    log,
  });
}
