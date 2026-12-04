import type { z } from 'zod';
import type { Answers } from '#src/http/endpoint.ts';
import type { JsonSchema, UrlSchema } from '#src/http/schemas.ts';
import { writing } from './writing.ts';
import type { Writing } from './writing.ts';

/** Declares a PATCH, which always has a body. */
export const patch = <
  Params extends z.ZodObject & UrlSchema,
  Declared extends Answers,
  Body extends JsonSchema,
>({
  body,
  ...declared
}: Writing<Params, Declared, { readonly body: z.output<Body> }> & {
  readonly body: Body;
}) => writing('PATCH', body, declared);
