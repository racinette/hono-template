import type { z } from 'zod';
import type { bodySchema } from './schema.ts';

export type Body = z.infer<typeof bodySchema>;
