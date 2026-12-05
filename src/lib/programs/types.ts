import type { metrics } from './metrics.js';

/** What a request was answered with, and how soon: its route is its path as the folders write it, not as it was asked. */
export type Answered = {
  readonly method: string;
  readonly route: string;
  readonly status: number;
  readonly ms: number;
};

/** What measures a program, as `metrics()` makes it. */
export type Metrics = ReturnType<typeof metrics>;
