import type { z } from 'zod';
import type { ratingSchema } from './schema.ts';

export type Rating = z.infer<typeof ratingSchema>;

/** What the critics say of the films, which another service knows. */
export type Reviews = {
  /** A film's rating, null where nobody has reviewed it; or why it could not be read. */
  readonly ratingOf: (film: {
    readonly title: string;
    readonly year: number;
  }) => Promise<
    { readonly rating: Rating | null } | { readonly error: unknown }
  >;
  /** Ends what it keeps open, as the program stops: it keeps nothing. */
  readonly close: () => Promise<void>;
};
