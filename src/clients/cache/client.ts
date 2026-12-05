import { createClient } from 'redis';
import { method } from '#src/clients/method.ts';
import { keptRatingSchema } from './schema.ts';
import type { Cache } from './types.ts';

/**
 * The cache in the Redis at a URL, over one connection, which the first call opens. A call waits so long for
 * its answer. While Redis is away each call is an error at once, and the connection is tried again by itself.
 */
export const cache = ({
  url,
  timeoutMs = 500,
  keptSeconds = 300,
}: {
  readonly url: string;
  readonly timeoutMs?: number;
  readonly keptSeconds?: number;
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
    close: async () => {
      if (opened === undefined) return;
      await opened;
      redis.destroy();
    },
  };
};
