/** Why a request was not answered with what it asked for: a code for a program, and a message for a person. */
import { z } from 'zod';
import type { JsonSchema } from '#src/lib/http/types.js';

/** An error by its code, as whatever may answer it declares it. */
export const errorNamed = <const Code extends string>(
  code: Code,
  description: string,
) =>
  z
    .object({
      error: z.literal(code).describe('Which error it is, for a program.'),
      message: z.string().describe('What went wrong, for a person.'),
    })
    .readonly()
    .describe(description);

export const badRequestSchema = errorNamed(
  'badRequest',
  'A parameter or the body does not read.',
) satisfies JsonSchema;
export const tooLargeSchema = errorNamed(
  'tooLarge',
  'The body is too large.',
) satisfies JsonSchema;
export const otherTypeSchema = errorNamed(
  'otherType',
  'The body is not sent as a type the endpoint takes.',
) satisfies JsonSchema;
export const otherMethodSchema = errorNamed(
  'otherMethod',
  'The path does not have the method.',
) satisfies JsonSchema;
export const notFoundSchema = errorNamed(
  'notFound',
  'No such route.',
) satisfies JsonSchema;
export const internalSchema = errorNamed(
  'internal',
  'The server failed to answer.',
) satisfies JsonSchema;
