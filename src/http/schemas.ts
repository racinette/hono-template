/** What a schema may be written as. */
import type { z } from 'zod';

/** JSON as it is written. A member named by a symbol is refused: JSON text has no place for it. */
export type Json =
  | null
  | boolean
  | number
  | string
  | readonly Json[]
  | { readonly [key: string]: Json; readonly [key: symbol]: never };

/**
 * A schema whose wire form is JSON, whatever it holds: every exported schema ends in `satisfies
 * JsonSchema`. Zod's core type, since @hono/zod-openapi gives its `ZodType` a method that no object
 * schema of JSON then satisfies.
 */
export type JsonSchema = z.core.$ZodType<unknown, Json>;

/** A schema of what a URL says, all of it text: the parameters of a path or a query. */
export type UrlSchema = z.core.$ZodType<
  unknown,
  { readonly [name: string]: string | undefined }
>;
