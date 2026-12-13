import { z } from 'zod';
import type { JsonSchema } from '#src/lib/http/types.js';

/**
 * A list's cursor as whoever reads the API has it: opaque text, given back as it was to read the next page.
 * What `cursor.ts` is in what `npm run build:wire` writes; the server reads the position in it.
 */
export const cursorOf: (
  position: z.ZodObject & JsonSchema,
) => z.ZodString = () => z.string().regex(/^[A-Za-z0-9_-]{1,4096}$/);
