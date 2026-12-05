import type { z } from 'zod';
import type { ClientMethod } from './types.js';

/**
 * A method of a client. What `run` gives, however it came by it, is read by `output`, so whoever calls has
 * what the schema says or nothing; what `run` throws, and what does not fit, is given back as the error.
 */
export const method =
  <Input extends readonly unknown[], Output extends z.ZodType>({
    output,
    run,
  }: {
    readonly output: Output;
    readonly run: (...input: Input) => unknown;
  }): ClientMethod<Input, z.output<Output>> =>
  async (...input) => {
    try {
      return { output: await output.parseAsync(await run(...input)) };
    } catch (error) {
      return { error };
    }
  };
