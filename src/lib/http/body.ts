import { jsonOf } from './json.js';

const read = new WeakMap<Request, Promise<Uint8Array | 'tooLarge'>>();

/**
 * The body of a request as it arrived, byte for byte, or that it is longer than so many bytes. It is read
 * once, whoever asks: a middleware first, and the endpoint's schema after it.
 */
export function bytesOf(
  request: Request,
  mostBytes: number,
): Promise<Uint8Array | 'tooLarge'> {
  const before = read.get(request);
  if (before !== undefined) return before;
  const reading = (async () => {
    if (Number(request.headers.get('content-length')) > mostBytes)
      return 'tooLarge';
    const chunks: Uint8Array[] = [];
    let bytes = 0;
    const body = request.body as AsyncIterable<Uint8Array> | null;
    for await (const chunk of body ?? []) {
      bytes += chunk.length;
      if (bytes > mostBytes) return 'tooLarge';
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  })();
  read.set(request, reading);
  return reading;
}

/**
 * The JSON a request has for its body; or why it has none: it is of another type, it is longer than so many
 * bytes, or it does not read. No more of it is kept than that.
 */
export async function bodyOf(
  request: Request,
  mostBytes: number,
): Promise<{ readonly json: unknown } | 'otherType' | 'tooLarge' | 'noJson'> {
  const type = request.headers.get('content-type') ?? '';
  if (!/^application\/json\s*(;|$)/i.test(type)) return 'otherType';
  try {
    const bytes = await bytesOf(request, mostBytes);
    if (bytes === 'tooLarge') return bytes;
    const text = new TextDecoder('utf-8', { fatal: true });
    return { json: jsonOf(text.decode(bytes)) };
  } catch {
    return 'noJson';
  }
}
