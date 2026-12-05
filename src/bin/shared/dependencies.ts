import type { Logger } from 'pino';
import { cache } from '#src/clients/cache/client.ts';
import { reviews } from '#src/clients/reviews/client.ts';
import { connect } from '#src/database/connect.ts';
import type { Clients, Dependencies } from '#src/types.ts';
import { closeAll } from './closeAll.ts';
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
  const clients: Clients = {
    cache: cache({ url: config.CACHE_URL }),
    reviews: reviews({ url: config.REVIEWS_URL }),
  };
  const pools = {
    reader: { close: () => reader.destroy() },
    writer: { close: () => writer.destroy() },
  };
  return {
    dependencies: { log, reader, writer, ...clients },
    close: () => closeAll({ ...pools, ...clients }, log),
  };
}
