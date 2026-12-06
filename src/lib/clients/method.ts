import type { z } from 'zod';
import type { ClientMethod, Streams } from './types.js';

type Declared<Input extends readonly unknown[], Output extends z.ZodType> = {
  readonly output: Output;
  readonly run: (...input: Input) => unknown;
};

/**
 * A method of a client. What `run` gives, however it came by it, is read by `output`, so whoever calls has
 * what the schema says or nothing; what `run` throws, and what does not fit, is given back as the error.
 *
 * One that gives bytes as they come says so, `streams: true`: what `run` gives then has them as `stream`,
 * which no schema reads and whoever calls has beside what the schema says of them.
 */
export function method<
  Input extends readonly unknown[],
  Output extends z.ZodType,
>(
  declared: Declared<Input, Output> & { readonly streams: true },
): ClientMethod<Input, Streams<z.output<Output>>>;
export function method<
  Input extends readonly unknown[],
  Output extends z.ZodType,
>(declared: Declared<Input, Output>): ClientMethod<Input, z.output<Output>>;
export function method<
  Input extends readonly unknown[],
  Output extends z.ZodType,
>({
  output,
  run,
  streams = false,
}: Declared<Input, Output> & { readonly streams?: boolean }): ClientMethod<
  Input,
  unknown
> {
  return async (...input) => {
    try {
      const given = await run(...input);
      const read: unknown = await output.parseAsync(given);
      if (!streams || read === null) return { output: read };
      const { stream } = given as { readonly stream?: unknown };
      if (!(stream instanceof ReadableStream))
        throw new TypeError('What was run gave no stream.');
      return { output: { ...(read as object), stream } };
    } catch (error) {
      return { error };
    }
  };
}
