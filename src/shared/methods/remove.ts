import type { z } from 'zod';
import type { Answers } from '#src/http/endpoint.ts';
import type { UrlSchema } from '#src/http/schemas.ts';
import { writing } from './writing.ts';
import type { Writing } from './writing.ts';

/** Declares a DELETE, which has no body. */
export const remove = <
  Params extends z.ZodObject & UrlSchema,
  Declared extends Answers,
>(
  declared: Writing<Params, Declared>,
) => writing('DELETE', null, declared);
