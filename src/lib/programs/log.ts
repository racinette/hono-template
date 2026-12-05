import { pino } from 'pino';
import type { Logger } from 'pino';
import { requestId } from './requestId.ts';

/** JSON lines to stdout, each with the id of the request it was logged for, where it was for one. */
export const logger = (level: string): Logger =>
  pino({
    level,
    base: { service: 'hono-template' },
    formatters: { level: (label) => ({ level: label }) },
    mixin: () => {
      const request = requestId();
      return request === undefined ? {} : { request };
    },
  });
