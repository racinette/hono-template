import { pino } from 'pino';
import type { Logger } from 'pino';
import { requestId } from './requestId.js';
import { traceId } from './traced.js';

/** JSON lines to stdout, each with the id of the request it was logged for, where it was for one, and of its trace, where it is traced. */
export const logger = (level: string): Logger =>
  pino({
    level,
    base: { service: 'hono-template' },
    formatters: { level: (label) => ({ level: label }) },
    mixin: () => {
      const request = requestId();
      const trace = traceId();
      return {
        ...(request !== undefined && { request }),
        ...(trace !== undefined && { trace }),
      };
    },
  });
