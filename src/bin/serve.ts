/**
 * The API: `npm run serve`. Runs until stopped (SIGINT or SIGTERM), also while the database is away: what
 * is asked meanwhile is answered with a 500, and once it is back as before.
 */
import { serve } from '@hono/node-server';
import { api } from '#src/app.ts';
import { configSchema } from '#src/config.ts';
import { configOf } from '#src/lib/settings/config.ts';
import { envOf } from '#src/lib/settings/env.ts';
import { serveEnvSchema } from '#src/envs/serve.ts';
import { dependenciesOf } from './shared/dependencies.ts';
import { logger } from '#src/lib/programs/log.ts';
import { stopping } from '#src/lib/programs/stopping.ts';

const env = envOf(serveEnvSchema, process.env);
const config = configOf(configSchema, env.ENVIRONMENT);
const log = logger(config.logLevel);
const { dependencies, close } = dependenciesOf(env, config, log);
const server = serve(
  {
    fetch: api(dependencies).fetch,
    hostname: config.http.host,
    port: config.http.port,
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
