import type { z } from 'zod';
import type { Writer } from '#src/database/types.ts';
import type { Answers, JsonSchema, UrlSchema } from '#src/http/types.ts';
import { endpoint } from './endpoint.ts';
import type { Declared } from './types.ts';

/** Declares a PATCH, which always has a body. */
export const PATCH = <
  Params extends z.ZodObject & UrlSchema,
  Statuses extends Answers,
  Body extends JsonSchema,
>({
  body,
  ...declared
}: Declared<Writer, Params, Statuses, { readonly body: z.output<Body> }> & {
  readonly body: Body;
}) => endpoint('PATCH', { body }, declared);
