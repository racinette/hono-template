import type { z } from 'zod';
import type { Writer } from '#src/database/types.ts';
import type { Answers, JsonSchema, UrlSchema } from '#src/http/types.ts';
import { endpoint } from './endpoint.ts';
import type { Declared } from './types.ts';

/** Declares a POST, which has a body where it declares one. */
export const POST = <
  Params extends z.ZodObject & UrlSchema,
  Statuses extends Answers,
  Body extends JsonSchema | null = null,
>({
  body,
  ...declared
}: Declared<
  Writer,
  Params,
  Statuses,
  { readonly body: Body extends JsonSchema ? z.output<Body> : null }
> & { readonly body?: Body }) =>
  endpoint('POST', { body: body ?? undefined }, declared);
