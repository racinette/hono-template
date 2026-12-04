import type { z } from 'zod';
import type { serveConfigSchema } from './config.ts';

export type ServeConfig = z.infer<typeof serveConfigSchema>;
