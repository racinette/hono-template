import type { Logger } from 'pino';
import type { DB } from '#src/database/types.gen.js';
import { cache } from '#src/clients/cache/client.js';
import { reviews } from '#src/clients/reviews/client.js';
import { connect } from '#src/lib/database/connect.js';
import { routed } from '#src/lib/programs/traced.js';
import type { Metrics } from '#src/lib/programs/types.js';
import type { Clients, Config, Dependencies, ServeEnv } from '#src/types.js';
import { closeAll } from '#src/lib/programs/closeAll.js';

/**
 * What the API stands on, made of what the machine sets and of the environment's settings, and what closes all of it;
 * measured where it is given what measures. Nothing connects until it is
 * first asked, so the API starts without any of them.
 */
export function dependenciesOf(
  env: ServeEnv,
  config: Config,
  log: Logger,
  measured?: Metrics,
): {
  readonly dependencies: Dependencies;
  readonly close: () => Promise<void>;
} {
  const { database, http } = config;
  const db = connect<DB>(env.DATABASE_URL, {
    log,
    max: database.pool,
    longestSilenceMs: database.silenceMs,
    ...(measured && {
      counted: ({ open, idle, waiting }) => {
        measured.counted(
          'db_pool_connections',
          'Connections to the database that are open.',
          open,
        );
        measured.counted(
          'db_pool_idle_connections',
          'Connections to the database that are open and not in use.',
          idle,
        );
        measured.counted(
          'db_pool_waiting',
          'Queries waiting for a connection to the database to be free.',
          waiting,
        );
      },
    }),
  });
  const clients: Clients = {
    cache: cache({ url: env.CACHE_URL, ...config.cache }),
    reviews: reviews({ url: env.REVIEWS_URL, ...config.reviews }),
  };
  return {
    dependencies: {
      log,
      db,
      answered: (request) => {
        routed(request);
        measured?.answered(request);
      },
      keys: new Map(
        env.API_KEYS.split(',').map((each) => {
          const [name = '', key = ''] = each.split(':');
          return [key, name];
        }),
      ),
      mostBodyBytes: http.mostBodyBytes,
      proxies: http.proxies,
      ...clients,
    },
    close: () =>
      closeAll({ db: { close: () => db.destroy() }, ...clients }, log),
  };
}
