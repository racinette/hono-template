import type { z } from 'zod';
import type { bodySchema } from './schema.js';

export type Body = z.infer<typeof bodySchema>;
