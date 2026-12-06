/** What a method gives with its bytes as they come, beside what its schema says of them: null where that is null. */
export type Streams<Output> = Output extends null
  ? null
  : Output & { readonly stream: ReadableStream<Uint8Array> };

/** A method of a client, as a handler calls it: what it gives, or why it gives nothing. */
export type ClientMethod<Input extends readonly unknown[], Output> = (
  ...input: Input
) => Promise<{ readonly output: Output } | { readonly error: unknown }>;
