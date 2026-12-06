/** The HTTP API: the routes over the database, as the library serves them, with what is this API's alone. */
import type { OpenAPIHono } from '@hono/zod-openapi';
import { z } from 'zod';
import { reply } from './lib/http/reply.js';
import { answering, server } from './lib/http/server.js';
import type { Routes } from './lib/http/types.js';
import { routes as own } from './routes.gen.js';
import {
  badRequestSchema,
  internalSchema,
  notFoundSchema,
  otherMethodSchema,
  otherTypeSchema,
  tooLargeSchema,
} from './shared/schemas/errors.js';
import type { Context, Dependencies } from './types.js';

const uncached = { 'Cache-Control': 'no-store' };

export function api(
  dependencies: Dependencies,
  /** The project's own, where this is left out: a test may have others. */
  routes: Routes<Context> = own,
): OpenAPIHono {
  const { mostBodyBytes, proxies, origins, answered, stopped, ...given } =
    dependencies;
  return server({
    info: {
      title: 'hono-template',
      version: '0.1.0',
      description: 'A cinema’s films, and when they are shown.',
    },
    routes,
    given,
    mostBytes: mostBodyBytes,
    proxies,
    origins,
    ...(stopped && { stopped }),
    unreadable: answering({ 400: badRequestSchema }, (error: z.ZodError) =>
      reply(
        400,
        { error: 'badRequest', message: z.prettifyError(error) },
        uncached,
      ),
    ),
    tooLarge: answering({ 413: tooLargeSchema }, (most: number) =>
      reply(
        413,
        {
          error: 'tooLarge',
          message: `The body has ${String(most)} bytes at most.`,
        },
        uncached,
      ),
    ),
    otherType: answering({ 415: otherTypeSchema }, (types: readonly string[]) =>
      reply(
        415,
        {
          error: 'otherType',
          message: `Send the body as ${types.join(' or ')}.`,
        },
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
    log: given.log,
    ...(answered && { answered }),
  });
}
