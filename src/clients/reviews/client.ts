import { method } from '#src/clients/method.ts';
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
  ratingOf: method({
    output: ratingSchema.nullable(),
    run: async ({ title, year }: { title: string; year: number }) => {
      const asked = new URL('/rating', url);
      asked.search = String(new URLSearchParams({ title, year: String(year) }));
      const signal = AbortSignal.timeout(timeoutMs);
      const response = await fetch(asked, { signal });
      if (response.status === 404) {
        await response.body?.cancel();
        return null;
      }
      if (!response.ok) {
        await response.body?.cancel();
        throw new Error(`The reviews answered ${String(response.status)}.`);
      }
      return response.json();
    },
  }),
  close: () => Promise.resolve(),
});
