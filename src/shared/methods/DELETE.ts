import type { z } from 'zod';
import type { Writer } from '#src/database/types.ts';
import type { Answers, UrlSchema } from '#src/http/types.ts';
import { endpoint } from './endpoint.ts';
import type { Declared } from './types.ts';

/** Declares a DELETE, which has no body. */
export const DELETE = <
  Params extends z.ZodObject & UrlSchema,
  Statuses extends Answers,
>(
  declared: Declared<Writer, Params, Statuses>,
) => endpoint('DELETE', {}, declared);
