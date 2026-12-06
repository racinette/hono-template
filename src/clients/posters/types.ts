import type { z } from 'zod';
import type { ClientMethod, Streams } from '#src/lib/clients/types.js';
import type { keptSchema, posterSchema, posterTypeSchema } from './schema.js';

export type PosterType = z.infer<typeof posterTypeSchema>;

/** The films' posters, each a file. */
export type Posters = {
  /**
   * Keeps a film's poster, of the bytes as they come, in place of the one it had, and says how many they were;
   * of bytes that end badly nothing is kept, and the one it had stays.
   */
  readonly keep: ClientMethod<
    [film: string, type: PosterType, bytes: ReadableStream<Uint8Array>],
    z.infer<typeof keptSchema>
  >;
  /** A film's poster, null where it has none. Whoever asks reads its bytes to their end, or ends them. */
  readonly of: ClientMethod<
    [film: string],
    Streams<z.infer<typeof posterSchema>> | null
  >;
  /** Ends what it keeps open, as the program stops: it keeps nothing. */
  readonly close: () => Promise<void>;
};
