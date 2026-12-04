import { z } from 'zod';
import { jsonOf } from './json.ts';
import type { JsonSchema } from './schemas.ts';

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

/** Whether an object somewhere in a schema drops the fields it does not know, as `z.object` does. */
export function dropsFields(schema: JsonSchema): boolean {
  const drops = (part: unknown): boolean => {
    if (typeof part !== 'object' || part === null) return false;
    const { type, properties, additionalProperties } = part as {
      readonly [name: string]: unknown;
    };
    return (
      (type === 'object' &&
        typeof properties === 'object' &&
        additionalProperties === undefined) ||
      Object.values(part).some(drops)
    );
  };
  return drops(z.toJSONSchema(schema, { io: 'input' }));
}
