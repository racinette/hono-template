import type { Logger } from 'pino';
import { reviews } from '#src/clients/reviews/client.ts';
import { connect } from '#src/database/connect.ts';
import type { Dependencies } from '#src/types.ts';
import type { ServeConfig } from './types.ts';

/**
 * What the API stands on, made from its configuration, and what closes all of it. Nothing connects until it is
 * first asked, so the API starts without any of them.
 */
export function dependenciesOf(
  config: ServeConfig,
  log: Logger,
): {
  readonly dependencies: Dependencies;
  readonly close: () => Promise<void>;
} {
  const longestSilenceMs = config.DATABASE_SILENCE_MS;
  const connected = (url: string, max: number) =>
    connect(url, { log, max, longestSilenceMs });
  const reader = connected(config.READER_DATABASE_URL, config.READER_POOL);
  const writer = connected(config.WRITER_DATABASE_URL, config.WRITER_POOL);
  return {
    dependencies: {
      log,
      reader,
      writer,
      reviews: reviews({ url: config.REVIEWS_URL }),
    },
    close: async () => {
      await Promise.all([reader.destroy(), writer.destroy()]);
    },
  };
}
