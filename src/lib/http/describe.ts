import { STATUS_CODES } from 'node:http';
import { createRoute } from '@hono/zod-openapi';
import { z } from 'zod';
import { isEvents } from './events.js';
import { isStreamed, isStreaming } from './streamed.js';
import type { Answers, AnyEndpoint, JsonSchema, Method } from './types.js';

/** A body of bytes, as the description has it. */
const bytesSchema = z.string().openapi({ type: 'string', format: 'binary' });

/** An answer as the description has it: what its schema says of itself, or the status's own name. */
function response(status: string, schemas: readonly Answers[number][]) {
  // One schema is said once, whoever else answers by it.
  const sent = schemas.find(isStreaming);
  if (sent)
    return {
      description: STATUS_CODES[status] ?? status,
      content: Object.fromEntries(
        sent.sends.map((type) => [type, { schema: bytesSchema }]),
      ),
    };
  const going = schemas.find(isEvents);
  if (going) {
    const { description = 'Events, for as long as they are listened to.' } =
      z.globalRegistry.get(going.event) ?? {};
    return {
      description: `Server-sent events, the data of each: ${description}`,
      content: { 'text/event-stream': { schema: going.event } },
    };
  }
  const [schema = null, ...others] = [
    ...new Set(
      schemas.filter(
        (each) => each !== null && !isStreaming(each) && !isEvents(each),
      ),
    ),
  ] as JsonSchema[];
  const named = STATUS_CODES[status] ?? status;
  if (schema === null) return { description: named };
  const { description = named } = z.globalRegistry.get(schema) ?? {};
  const described = others.length === 0 ? schema : z.union([schema, ...others]);
  return {
    description,
    content: { 'application/json': { schema: described } },
  };
}

/**
 * A query with each default as a caller has it. @hono/zod-openapi leaves out that of a codec, or writes the value
 * it holds.
 */
function withDefaults({ shape }: z.ZodObject): z.ZodObject {
  const described = Object.entries<z.ZodType>(shape).map(([name, schema]) => {
    if (!(schema instanceof z.ZodDefault)) return [name, schema];
    const held = schema.parse(undefined);
    const value = typeof held === 'number' ? held : z.encode(schema, held);
    return [name, schema.meta({ ...schema.meta(), default: value })];
  });
  return z.object(Object.fromEntries(described) as z.ZodRawShape);
}

/**
 * An endpoint as the API's description has it, grouped with its neighbours by the first folder under
 * api/: every status it declares and every one the server may answer it with, with both schemas where
 * they share one, how a caller says who they are to the middlewares it is behind, all of them at once, and the
 * headers those read.
 */
export function describe<Given>(
  path: string,
  endpoint: AnyEndpoint<Method, Given>,
  byServer: readonly Answers[],
) {
  const { method, summary, description, params, query, body } = endpoint;
  const [, , group = ''] = path.split('/');
  const answers = [endpoint.answers, ...byServer].flatMap(
    Object.entries<Answers[number]>,
  );
  const statuses = [...new Set(answers.map(([status]) => status))];
  const schemes = (endpoint.through ?? []).flatMap(({ security = {} }) =>
    Object.keys(security),
  );
  const read = Object.assign(
    {},
    ...(endpoint.through ?? []).map((each) => each.headers ?? {}),
  ) as { readonly [name: string]: string };
  const headersSchema = z.object(
    Object.fromEntries(
      Object.entries(read).map(([name, what]) => [
        name,
        z.string().describe(what),
      ]),
    ),
  );
  return createRoute({
    method: method.toLowerCase() as Lowercase<Method>,
    path,
    tags: [group.charAt(0).toUpperCase() + group.slice(1)],
    summary,
    ...(description && { description }),
    ...(schemes.length > 0 && {
      security: [Object.fromEntries(schemes.map((name) => [name, []]))],
    }),
    request: {
      params,
      query: withDefaults(query),
      ...(Object.keys(read).length > 0 && { headers: headersSchema }),
      ...(body !== null && {
        body: {
          required: true,
          content: isStreamed(body)
            ? Object.fromEntries(
                body.types.map((type) => [type, { schema: bytesSchema }]),
              )
            : { 'application/json': { schema: body } },
        },
      }),
    },
    responses: Object.fromEntries(
      statuses.map((status) => [
        status,
        response(
          status,
          answers.flatMap(([each, schema]) =>
            each === status ? [schema] : [],
          ),
        ),
      ]),
    ),
  });
}
