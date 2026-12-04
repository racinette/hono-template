import { z } from 'zod';
import type { JsonSchema } from './schemas.ts';

/** Postgres has no text with a NUL in it, and refuses a query that is given one. */
const refusingNul = (_: string, value: unknown): unknown => {
  if (typeof value === 'string' && value.includes('\0'))
    throw new Error('A text of the cursor has a NUL.');
  return value;
};

/**
 * The schema of a list's cursor, which says where a page ended: opaque text to whoever reads the API,
 * and the values the list is ordered by to the server, each by its own schema. A text that is none, or
 * whose values their schemas refuse, does not read.
 */
export const cursorOf = <Position extends z.ZodObject & JsonSchema>(
  position: Position,
): z.ZodCodec<z.ZodString, Position> =>
  z.codec(
    z
      .string()
      .regex(/^[A-Za-z0-9_-]{1,4096}$/)
      .describe('Where a page ended, from the page'),
    position,
    {
      decode: (text, context) => {
        try {
          const json = Buffer.from(text, 'base64url').toString('utf8');
          return JSON.parse(json, refusingNul) as z.input<Position>;
        } catch {
          const message = 'The cursor does not read.';
          context.issues.push({ code: 'custom', message, input: text });
          return z.NEVER;
        }
      },
      encode: (at) => Buffer.from(JSON.stringify(at)).toString('base64url'),
    },
  );
