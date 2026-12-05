import type { Logger } from 'pino';
import type { DB } from '#src/database/types.gen.ts';
import { cache } from '#src/clients/cache/client.ts';
import { reviews } from '#src/clients/reviews/client.ts';
import { connect } from '#src/lib/database/connect.ts';
import type { Clients, Config, Dependencies, ServeEnv } from '#src/types.ts';
import { closeAll } from '#src/lib/programs/closeAll.ts';

/**
 * What the API stands on, made of what the machine sets and of the environment's settings, and what closes all of it. Nothing connects until it is
 * first asked, so the API starts without any of them.
 */
export function dependenciesOf(
  env: ServeEnv,
  config: Config,
  log: Logger,
): {
  readonly dependencies: Dependencies;
  readonly close: () => Promise<void>;
} {
  const { database, http } = config;
  const connected = (url: string, max: number) =>
    connect<DB>(url, { log, max, longestSilenceMs: database.silenceMs });
  const reader = connected(env.READER_DATABASE_URL, database.readerPool);
  const writer = connected(env.WRITER_DATABASE_URL, database.writerPool);
  const clients: Clients = {
    cache: cache({ url: env.CACHE_URL, ...config.cache }),
    reviews: reviews({ url: env.REVIEWS_URL, ...config.reviews }),
  };
  const pools = {
    reader: { close: () => reader.destroy() },
    writer: { close: () => writer.destroy() },
  };
  return {
    dependencies: {
      log,
      reader,
      writer,
      mostBodyBytes: http.mostBodyBytes,
      ...clients,
    },
    close: () => closeAll({ ...pools, ...clients }, log),
  };
}
