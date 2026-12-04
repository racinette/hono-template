import { ratingSchema } from './schema.ts';
import type { Reviews } from './types.ts';

/** The reviews at a URL. An answer is waited for so long, and nothing is asked again. */
export const reviews = ({
  url,
  timeoutMs = 2000,
}: {
  readonly url: string;
  readonly timeoutMs?: number;
}): Reviews => ({
  ratingOf: async ({ title, year }) => {
    const asked = new URL('/rating', url);
    asked.search = String(new URLSearchParams({ title, year: String(year) }));
    try {
      const signal = AbortSignal.timeout(timeoutMs);
      const response = await fetch(asked, { signal });
      if (response.status === 404) {
        await response.body?.cancel();
        return { rating: null };
      }
      if (!response.ok) {
        await response.body?.cancel();
        throw new Error(`The reviews answered ${String(response.status)}.`);
      }
      return { rating: ratingSchema.parse(await response.json()) };
    } catch (error) {
      return { error };
    }
  },
  close: () => Promise.resolve(),
});
