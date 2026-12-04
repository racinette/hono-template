import { pino } from 'pino';
import type { Logger } from 'pino';

/** JSON lines to stdout. */
export const logger = (level: string): Logger =>
  pino({
    level,
    base: { service: 'hono-template' },
    formatters: { level: (label) => ({ level: label }) },
  });
