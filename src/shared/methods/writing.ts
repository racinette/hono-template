import { z } from 'zod';
import type { Database, Writer } from '#src/database/connect.ts';
import { writeIn } from '#src/database/transactions.ts';
import type { Answers, Endpoint, Method, Reply } from '#src/http/endpoint.ts';
import { textOf } from '#src/http/json.ts';
import type { JsonSchema, UrlSchema } from '#src/http/schemas.ts';

/** What every method that writes is declared with; `Asked` is what it is given beside them, its body where it has one. */
export type Writing<
  Params extends z.ZodObject & UrlSchema,
  Declared extends Answers,
  Asked extends object = object,
> = {
  readonly summary: string;
  readonly description: string;
  /** Left out where its path has none. */
  readonly params?: Params;
  readonly answers: Declared;
  readonly write: (
    request: Asked & {
      readonly db: Writer;
      readonly params: z.output<Params>;
    },
  ) => Promise<Reply<Declared>>;
};

/**
 * What the methods that write have in common. Each is written in one transaction, as the role that may write
 * rows and nothing else. It is undone where `write` throws, where its answer is not its schema's, and where
 * it answers with 400 or above. No cache keeps the answer, and nothing is tried again: where the database is
 * lost as the write commits, the answer is a 500 and the write may have happened or not.
 *
 * Every write goes through here, so this is where a project checks who may, by the request's headers and
 * before the transaction, and says in `also` what it answers whoever may not.
 */
export const writing = <
  Verb extends Exclude<Method, 'GET'>,
  Params extends z.ZodObject & UrlSchema,
  Declared extends Answers,
  Asked extends object,
>(
  method: Verb,
  body: JsonSchema | null,
  { write, params, ...described }: Writing<Params, Declared, Asked>,
): Endpoint<Verb, { readonly writer: Database }> => ({
  ...described,
  method,
  params: params ?? z.object({}),
  query: z.object({}),
  body,
  answer: async ({ writer, params, body }): Promise<Reply<Answers>> => {
    const answer = await writeIn<Reply<Answers>>(
      writer,
      async (db) => {
        // As their own schemas read them, which the server knows only as some endpoint's.
        const answer: Reply<Answers> = await write({
          ...({ body } as Asked),
          db,
          params: params as z.output<Params>,
        });
        // One its schema refuses is found here, while the write can still be undone.
        textOf(described.answers, answer);
        return answer;
      },
      ({ status }) => status >= 400,
    );
    return {
      ...answer,
      headers: { ...answer.headers, 'Cache-Control': 'no-store' },
    };
  },
});
