import type { Logger } from 'pino';

/** Ends each, whatever becomes of another, and logs one that would not. */
export async function closeAll(
  open: Readonly<Record<string, { readonly close: () => Promise<void> }>>,
  log: Pick<Logger, 'error'>,
): Promise<void> {
  const closing = Object.entries(open).map(async ([name, each]) => {
    try {
      await each.close();
    } catch (error) {
      log.error({ err: error, name }, 'A connection did not close.');
    }
  });
  await Promise.all(closing);
}
