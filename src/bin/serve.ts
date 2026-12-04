/**
 * The API: `npm run serve`. Runs until stopped (SIGINT or SIGTERM), also while the database is away: what
 * is asked meanwhile is answered with a 500, and once it is back as before.
 */
import { serve } from '@hono/node-server';
import { api } from '#src/app.ts';
import { connect } from '#src/database/connect.ts';
import { configOf, serveConfigSchema } from './shared/config.ts';
import { logger } from './shared/log.ts';
import { stopping } from './shared/stopping.ts';

/** A request that waits longer for the database fails, as one does at once while it is away. */
const LONGEST_SILENCE_MS = 15_000;

const config = configOf(serveConfigSchema, process.env);
const log = logger(config.LOG_LEVEL);
const db = connect(config.READER_DATABASE_URL, {
  log,
  max: config.READER_POOL,
  longestSilenceMs: LONGEST_SILENCE_MS,
});
const server = serve(
  {
    fetch: api({ db, log }).fetch,
    hostname: config.HTTP_HOST,
    port: config.HTTP_PORT,
  },
  ({ address, port }) => {
    log.info({ address, port }, 'The API is listening.');
  },
);
stopping(log).addEventListener('abort', () => {
  server.close(() => {
    void db.destroy();
  });
});
