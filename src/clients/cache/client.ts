import { createClient } from 'redis';
import { method } from '#src/lib/clients/method.js';
import {
  callerSchema,
  keptRatingSchema,
  leftSchema,
  lockSchema,
  unlockedSchema,
} from './schema.js';
import type { Cache } from './types.js';

/**
 * The cache in the Redis at a URL, over one connection, which the first call opens. A call waits so long for
 * its answer. While Redis is away each call is an error at once, and the connection is tried again by itself.
 */
export const cache = ({
  url,
  timeoutMs,
  keptSeconds,
  asksPerMinute,
  callerSeconds,
  lockSeconds,
}: {
  readonly url: string;
  readonly timeoutMs: number;
  readonly keptSeconds: number;
  readonly asksPerMinute: number;
  readonly callerSeconds: number;
  readonly lockSeconds: number;
}): Cache => {
  const redis = createClient({
    url,
    disableOfflineQueue: true,
    socket: { connectTimeout: timeoutMs },
    commandOptions: { timeout: timeoutMs, rejectInFlight: true },
  });
  // Without a listener an error of the connection ends the program. Each call says its own.
  redis.on('error', () => undefined);
  let opened: Promise<void> | undefined;
  /** Settles once the first attempt to connect has gone either way. */
  const open = () =>
    (opened ??= new Promise<void>((resolve) => {
      redis.once('ready', resolve);
      redis.once('error', () => {
        resolve();
      });
      // It is rejected where the client is closed while it still tries.
      redis.connect().catch(() => undefined);
    }));
  const keyOf = (film: string) => `rating:${film}`;
  return {
    ratingOf: method({
      output: keptRatingSchema.nullable(),
      run: async (film: string) => {
        await open();
        const kept = await redis.get(keyOf(film));
        return kept === null ? null : (JSON.parse(kept) as unknown);
      },
    }),
    keepRating: method({
      output: keptRatingSchema,
      run: async (film: string, kept: unknown) => {
        await open();
        const expiration = { type: 'EX', value: keptSeconds } as const;
        await redis.set(keyOf(film), JSON.stringify(kept), { expiration });
        return kept;
      },
    }),
    leftFor: method({
      output: leftSchema,
      run: async (who: string) => {
        await open();
        // A count for each minute, which is gone the minute after.
        const key = `asked:${who}:${String(Math.floor(Date.now() / 60_000))}`;
        const [count] = await redis.multi().incr(key).expire(key, 120).exec();
        return asksPerMinute - Number(count);
      },
    }),
    callerOf: method({
      output: callerSchema.nullable(),
      run: async (hash: string) => {
        await open();
        return redis.get(`caller:${hash}`);
      },
    }),
    keepCaller: method({
      output: callerSchema,
      run: async (hash: string, caller: unknown) => {
        await open();
        const expiration = { type: 'EX', value: callerSeconds } as const;
        await redis.set(`caller:${hash}`, String(caller), { expiration });
        return caller;
      },
    }),
    lock: method({
      output: lockSchema,
      run: async (name: string) => {
        await open();
        const holder = crypto.randomUUID();
        const taken = await redis.set(`lock:${name}`, holder, {
          condition: 'NX',
          expiration: { type: 'EX', value: lockSeconds },
        });
        return taken === null ? null : holder;
      },
    }),
    unlock: method({
      output: unlockedSchema,
      run: async (name: string, holder: string) => {
        await open();
        // Only its holder's: one let go by itself may be another's by now.
        const gone = await redis.eval(
          "return redis.call('get', KEYS[1]) == ARGV[1] and redis.call('del', KEYS[1]) or 0",
          { keys: [`lock:${name}`], arguments: [holder] },
        );
        return gone === 1;
      },
    }),
    close: async () => {
      if (opened === undefined) return;
      await opened;
      redis.destroy();
    },
  };
};
