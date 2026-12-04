/**
 * The API: `npm run serve`. Runs until stopped (SIGINT or SIGTERM), also while the database is away: what
 * is asked meanwhile is answered with a 500, and once it is back as before.
 */
import { serve } from '@hono/node-server';
import { api } from '#src/app.ts';
import { configOf, serveConfigSchema } from './shared/config.ts';
import { dependenciesOf } from './shared/dependencies.ts';
import { logger } from './shared/log.ts';
import { stopping } from './shared/stopping.ts';

const config = configOf(serveConfigSchema, process.env);
const log = logger(config.LOG_LEVEL);
const { dependencies, close } = dependenciesOf(config, log);
const server = serve(
  {
    fetch: api(dependencies).fetch,
    hostname: config.HTTP_HOST,
    port: config.HTTP_PORT,
  },
  ({ address, port }) => {
    log.info({ address, port }, 'The API is listening.');
  },
);
stopping(log).addEventListener('abort', () => {
  server.close(() => {
    void close();
  });
});
