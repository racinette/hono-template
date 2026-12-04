/** The HTTP API: the routes over the database, as the library serves them, with what is this API's alone. */
import type { OpenAPIHono } from '@hono/zod-openapi';
import { z } from 'zod';
import type { Reader, Writer } from './database/types.ts';
import { reply } from './http/reply.ts';
import { answering, server } from './http/server.ts';
import type { Routes } from './http/types.ts';
import { routes as own } from './routes.gen.ts';
import {
  badRequestSchema,
  internalSchema,
  notFoundSchema,
  otherMethodSchema,
  otherTypeSchema,
  tooLargeSchema,
} from './shared/schemas/errors.ts';
import type { Context, Dependencies } from './types.ts';

/** The most bytes of a body. */
const MOST_BYTES = 100_000;
const uncached = { 'Cache-Control': 'no-store' };

export function api(
  dependencies: Dependencies,
  /** The project's own, where this is left out: a test may have others. */
  routes: Routes<Context<Reader>, Context<Writer>> = own,
): OpenAPIHono {
  const { reader, writer, ...shared } = dependencies;
  return server({
    info: {
      title: 'hono-template',
      version: '0.1.0',
      description: 'A cinema’s films, and when they are shown.',
    },
    routes,
    given: {
      reading: { ...shared, db: reader },
      writing: { ...shared, db: writer },
    },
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
    log: shared.log,
  });
}
