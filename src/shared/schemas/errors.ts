/** Why a request was not answered with what it asked for: a code for a program, and a message for a person. */
import { z } from 'zod';
import type { JsonSchema } from '#src/http/schemas.ts';

/** An error by its code, as whatever may answer it declares it. */
export const errorNamed = <const Code extends string>(
  code: Code,
  description: string,
) =>
  z
    .object({ error: z.literal(code), message: z.string() })
    .readonly()
    .describe(description);

export const badRequestSchema = errorNamed(
  'badRequest',
  'A parameter does not read.',
) satisfies JsonSchema;
export const notFoundSchema = errorNamed(
  'notFound',
  'No such route.',
) satisfies JsonSchema;
export const internalSchema = errorNamed(
  'internal',
  'The server failed to answer.',
) satisfies JsonSchema;
