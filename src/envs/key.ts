import { z } from 'zod';
import { environmentSchema } from '#src/lib/settings/env.js';

/** Of what makes a key: `npm run key`. */
export const keyEnvSchema = z.object({
  ENVIRONMENT: environmentSchema,
  /** The database, as a user that may write rows. */
  DATABASE_URL: z.url(),
});
