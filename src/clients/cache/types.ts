import type { z } from 'zod';
import type { ClientMethod } from '#src/lib/clients/types.ts';
import type { keptRatingSchema } from './schema.ts';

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
  /** Ends the connection, where one was opened. */
  readonly close: () => Promise<void>;
};
