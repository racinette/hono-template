/**
 * The API: `npm run serve`. Runs until stopped (SIGINT or SIGTERM), also while the database is away: what
 * is asked meanwhile is answered with a 500, and once it is back as before. Its metrics are served beside it,
 * on a port of their own.
 */
import { serve } from '@hono/node-server';
import { api } from '#src/app.js';
import { configSchema } from '#src/config.js';
import { configOf } from '#src/lib/settings/config.js';
import { envOf } from '#src/lib/settings/env.js';
import { serveEnvSchema } from '#src/envs/serve.js';
import { dependenciesOf } from './shared/dependencies.js';
import { crashing } from '#src/lib/programs/crashing.js';
import { logger } from '#src/lib/programs/log.js';
import { metrics } from '#src/lib/programs/metrics.js';
import { stopping } from '#src/lib/programs/stopping.js';

const env = envOf(serveEnvSchema, process.env);
const config = configOf(configSchema, env.ENVIRONMENT);
const log = logger(config.logLevel);
crashing(log);
const measured = metrics();
const { dependencies, close } = dependenciesOf(env, config, log, measured);
const stopped = stopping(log);
const measuring = await measured.serve(config.metrics);
log.info({ port: measuring.port }, 'The metrics are served.');
const server = serve(
  {
    fetch: api({ ...dependencies, stopped }).fetch,
    hostname: config.http.host,
    port: config.http.port,
  },
  ({ address, port }) => {
    log.info({ address, port }, 'The API is listening.');
  },
);
stopped.addEventListener('abort', () => {
  // A connection that was being answered when this began is kept open after, for another request: it is
  // closed once it is answered, as those that had none were at once.
  const idle = setInterval(() => {
    if ('closeIdleConnections' in server) server.closeIdleConnections();
  }, 50);
  server.close(() => {
    clearInterval(idle);
    void measuring.close().then(close);
  });
});
