/**
 * The database through Kysely over `pg`, which gives a bigint back as text: here it is a `bigint`, as the
 * generated types say, and so are those of an array.
 */
import { Socket } from 'node:net';
import { Kysely, PostgresDialect } from 'kysely';
import pg from 'pg';
import type { Logger } from 'pino';
import type { Database } from './types.ts';

const INT8_ARRAY = 1016;
const types = new pg.TypeOverrides();
const textsOf = types.getTypeParser(INT8_ARRAY) as unknown as (
  text: string,
) => readonly (string | null)[];
types.setTypeParser(pg.types.builtins.INT8, BigInt);
types.setTypeParser(INT8_ARRAY, (text) =>
  textsOf(text).map((each) => (each === null ? null : BigInt(each))),
);

/** How long a connection may take to open, or, where all are in use, to be free. */
const CONNECT_MS = 5000;

/**
 * What a session asks of the server, so that it notices within half a minute a client that is gone
 * without a word, and within seconds one that left in the middle of a query. By its defaults the first
 * takes two hours, for which a client that is gone would hold what it locked.
 */
const SESSION = [
  '-c tcp_keepalives_idle=10',
  '-c tcp_keepalives_interval=5',
  '-c tcp_user_timeout=30000',
  '-c client_connection_check_interval=5000',
].join(' ');

/**
 * A socket that closes itself, failing the query that waits on it, once the server has sent nothing for
 * so long. `pg`'s own query timeout would leave the connection in the pool, with the query still on it.
 */
const closingAfter = (silenceMs: number) => () => {
  const socket = new Socket();
  return socket.setTimeout(silenceMs, () => {
    socket.destroy(
      new Error(`The database sent nothing for ${String(silenceMs)} ms.`),
    );
  });
};

/**
 * Connects to a database, with at most so many connections; ended by its `destroy()`. A connection the
 * server or the network ends is logged and left: what was asked on it throws, and the next query opens
 * another.
 */
export const connect = <Tables>(
  url: string,
  {
    log,
    max = 4,
    longestSilenceMs,
    counted,
  }: {
    readonly log: Pick<Logger, 'warn'>;
    readonly max?: number;
    /**
     * How long a query may wait for the server to send anything; as long as the connection lasts where
     * this is left out. Longer than the pool keeps an idle connection, ten seconds.
     */
    readonly longestSilenceMs?: number;
    /** Given what counts the pool's connections, for a program that measures them. */
    readonly counted?: (counts: {
      /** Those open, in use or not. */
      readonly open: () => number;
      /** Those open that nothing uses. */
      readonly idle: () => number;
      /** What waits for one to be free. */
      readonly waiting: () => number;
    }) => void;
  },
): Database<Tables> => {
  const pool = new pg.Pool({
    connectionString: url,
    max,
    types,
    connectionTimeoutMillis: CONNECT_MS,
    keepAlive: true,
    keepAliveInitialDelayMillis: 10_000,
    options: SESSION,
    ...(longestSilenceMs !== undefined && {
      stream: closingAfter(longestSilenceMs),
    }),
  });
  // An 'error' event nobody listens to ends the process, and a connection has one whenever it is lost,
  // in use or not.
  pool.on('connect', (connection) => {
    connection.on('error', (error) => {
      log.warn({ err: error }, 'A connection to the database was lost.');
    });
  });
  // The pool repeats those of its idle connections, which are logged by now.
  pool.on('error', () => undefined);
  counted?.({
    open: () => pool.totalCount,
    idle: () => pool.idleCount,
    waiting: () => pool.waitingCount,
  });
  return new Kysely<Tables>({ dialect: new PostgresDialect({ pool }) });
};
