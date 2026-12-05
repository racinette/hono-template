import { jsonOf } from './json.js';

/**
 * The JSON a request has for its body; or why it has none: it is of another type, it is longer than so many
 * bytes, or it does not read. No more of it is kept than that.
 */
export async function bodyOf(
  request: Request,
  mostBytes: number,
): Promise<{ readonly json: unknown } | 'otherType' | 'tooLarge' | 'noJson'> {
  const { headers } = request;
  const body = request.body as AsyncIterable<Uint8Array> | null;
  const type = headers.get('content-type') ?? '';
  if (!/^application\/json\s*(;|$)/i.test(type)) return 'otherType';
  if (Number(headers.get('content-length')) > mostBytes) return 'tooLarge';
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    for await (const chunk of body ?? []) {
      bytes += chunk.length;
      if (bytes > mostBytes) return 'tooLarge';
      chunks.push(chunk);
    }
    const text = new TextDecoder('utf-8', { fatal: true });
    return { json: jsonOf(text.decode(Buffer.concat(chunks))) };
  } catch {
    return 'noJson';
  }
}
