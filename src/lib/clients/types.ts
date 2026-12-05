/** A method of a client, as a handler calls it: what it gives, or why it gives nothing. */
export type ClientMethod<Input extends readonly unknown[], Output> = (
  ...input: Input
) => Promise<{ readonly output: Output } | { readonly error: unknown }>;
