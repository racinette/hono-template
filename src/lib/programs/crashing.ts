import type { Logger } from 'pino';

/**
 * Logs what nothing caught, and ends the program: after an error nobody handled it is in no state anyone
 * knows, and what runs it starts another.
 */
export function crashing(log: Pick<Logger, 'fatal'>): void {
  for (const event of ['uncaughtException', 'unhandledRejection'] as const)
    process.on(event, (error: unknown) => {
      log.fatal({ err: error }, 'The program failed, and ends.');
      process.exit(1);
    });
}
