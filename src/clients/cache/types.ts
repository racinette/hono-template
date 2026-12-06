import type { z } from 'zod';
import type { ClientMethod } from '#src/lib/clients/types.js';
import type { keptRatingSchema } from './schema.js';

export type KeptRating = z.infer<typeof keptRatingSchema>;

/** What was asked of slower services lately, kept for a while in Redis. */
export type Cache = {
  /** What is kept of a film by its name, null where nothing is, or no longer. */
  readonly ratingOf: ClientMethod<[film: string], KeptRating | null>;
  /** Keeps it of a film, for as long as the client is set to. */
  readonly keepRating: ClientMethod<
    [film: string, kept: KeptRating],
    KeptRating
  >;
  /**
   * Counts one more request of whoever asks, by where they ask from, and gives how many more they may make
   * this minute: less than none where this one was too many.
   */
  readonly leftFor: ClientMethod<[who: string], number>;
  /** Whose the key of a hash is, null where that is not kept, or no longer. */
  readonly callerOf: ClientMethod<[hash: string], string | null>;
  /** Keeps whose the key of a hash is, for as long as the client is set to. */
  readonly keepCaller: ClientMethod<[hash: string, caller: string], string>;
  /**
   * Takes the lock of a name, where nobody holds it, and gives what lets it go; null where somebody does. It
   * is let go by itself after as long as the client is set to.
   */
  readonly lock: ClientMethod<[name: string], string | null>;
  /** Lets the lock of a name go, by what taking it gave: false where it is not held by that any more. */
  readonly unlock: ClientMethod<[name: string, holder: string], boolean>;
  /** Ends the connection, where one was opened. */
  readonly close: () => Promise<void>;
};
