import type { Streamed, Streaming } from './types.js';

/**
 * Declares a body that is no JSON: `body: streamed({ types: ['image/png'], mostBytes: 5_000_000 })`. A request
 * of another type is answered that it is, and one of more bytes that it is too large; the handler has the
 * type and the bytes as they come, `body.stream`, to send on or to write down as they do. Nothing reads them
 * before it, so what they are is the handler's to check.
 */
export const streamed = <const Type extends string>(
  declared: Streamed<Type>,
): Streamed<Type> => declared;

/** Whether an endpoint takes its body so. */
export const isStreamed = (body: object | null): body is Streamed =>
  body !== null && 'mostBytes' in body && 'types' in body;

/**
 * Declares an answer's body that is no JSON: `answers: { 200: streaming(['image/png']) }`. The handler gives the
 * type it is of, one of these, and its bytes as they come: `reply(200, { type, stream })`. A GET's has no ETag
 * but the one its handler gives it, as nothing reads the bytes to make one.
 */
export const streaming = <const Type extends string>(
  sends: readonly Type[],
): Streaming<Type> => ({ sends });

/** Whether a status is answered so. */
export const isStreaming = (schema: object | null): schema is Streaming =>
  schema !== null && 'sends' in schema;

/**
 * The bytes of a request as they come, and no more of them than so many: past that the stream fails, and
 * `exceeded` says so.
 */
export function bounded(
  body: ReadableStream<Uint8Array> | null,
  mostBytes: number,
): {
  readonly stream: ReadableStream<Uint8Array>;
  readonly exceeded: () => boolean;
} {
  let bytes = 0;
  let over = false;
  const counting = new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      bytes += chunk.length;
      if (bytes > mostBytes) {
        over = true;
        controller.error(
          new RangeError(`The body has more than ${String(mostBytes)} bytes.`),
        );
      } else controller.enqueue(chunk);
    },
  });
  const none = new ReadableStream<Uint8Array>({
    start: (controller) => {
      controller.close();
    },
  });
  return {
    stream: (body ?? none).pipeThrough(counting),
    exceeded: () => over,
  };
}
