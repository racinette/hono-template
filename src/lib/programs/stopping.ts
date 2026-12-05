import type { Logger } from 'pino';

/** How long a program may take to finish what it is doing once it is stopped. */
const FINISHING_MS = 5000;

/**
 * Aborted when the program is stopped (SIGINT or SIGTERM). A program that still waits for an answer some
 * seconds after is ended.
 */
export function stopping(log: Logger): AbortSignal {
  const stop = new AbortController();
  for (const signal of ['SIGINT', 'SIGTERM'] as const)
    process.once(signal, () => {
      setTimeout(() => {
        log.warn('Ended while still waiting for an answer.');
        process.exit();
      }, FINISHING_MS).unref();
      stop.abort();
    });
  return stop.signal;
}
