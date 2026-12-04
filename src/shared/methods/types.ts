import type { z } from 'zod';
import type { Reader } from '#src/database/types.ts';
import type { Answers, Reply, UrlSchema } from '#src/http/types.ts';
import type { Context } from '#src/types.ts';

/** What every endpoint is declared with; `Asked` is what its handler is given of a request beside the parameters of its path. */
export type Declared<
  Db extends Reader,
  Params extends z.ZodObject & UrlSchema,
  Statuses extends Answers,
  Asked extends object = object,
> = {
  readonly summary: string;
  readonly description: string;
  /** Left out where its path has none. */
  readonly params?: Params;
  /** Every status it answers with, each with its body's schema, or null where it has none. */
  readonly answers: Statuses;
  readonly handle: (
    context: Context<Db>,
    asked: Asked & { readonly params: z.output<Params> },
  ) => Promise<Reply<Statuses>>;
};
