/**
 * The API: `npm run serve`. Runs until stopped (SIGINT or SIGTERM), also while the database is away: what
 * is asked meanwhile is answered with a 500, and once it is back as before. Its metrics are served beside it,
 * on a port of their own.
 */
import { serve } from '@hono/node-server';
import { api } from '#src/app.ts';
import { configSchema } from '#src/config.ts';
import { configOf } from '#src/lib/settings/config.ts';
import { envOf } from '#src/lib/settings/env.ts';
import { serveEnvSchema } from '#src/envs/serve.ts';
import { dependenciesOf } from './shared/dependencies.ts';
import { crashing } from '#src/lib/programs/crashing.ts';
import { logger } from '#src/lib/programs/log.ts';
import { metrics } from '#src/lib/programs/metrics.ts';
import { stopping } from '#src/lib/programs/stopping.ts';

const env = envOf(serveEnvSchema, process.env);
const config = configOf(configSchema, env.ENVIRONMENT);
const log = logger(config.logLevel);
crashing(log);
const measured = metrics();
const { dependencies, close } = dependenciesOf(env, config, log, measured);
const measuring = await measured.serve(config.metrics);
log.info({ port: measuring.port }, 'The metrics are served.');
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
    void measuring.close().then(close);
  });
});
