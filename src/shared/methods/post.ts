import type { z } from 'zod';
import type { Answers } from '#src/http/endpoint.ts';
import type { JsonSchema, UrlSchema } from '#src/http/schemas.ts';
import { writing } from './writing.ts';
import type { Writing } from './writing.ts';

/** Declares a POST, which has a body where it declares one. */
export const post = <
  Params extends z.ZodObject & UrlSchema,
  Declared extends Answers,
  Body extends JsonSchema | null = null,
>({
  body,
  ...declared
}: Writing<
  Params,
  Declared,
  { readonly body: Body extends JsonSchema ? z.output<Body> : null }
> & { readonly body?: Body }) => writing('POST', body ?? null, declared);
