import { z } from 'zod';
import * as wire from './cursor.wire.js';
import { jsonOf } from './json.js';
import type { JsonSchema } from './types.js';

const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });

/** Base64url encode/decode via standard Web APIs so exported endpoint schemas work in browsers too. */
function encodeBase64Url(text: string): string {
  const bytes = encoder.encode(text);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary)
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');
}

function decodeBase64Url(text: string): string {
  if (text.length % 4 === 1) throw new Error('Invalid base64url length.');
  const padded = text
    .replaceAll('-', '+')
    .replaceAll('_', '/')
    .padEnd(Math.ceil(text.length / 4) * 4, '=');
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return decoder.decode(bytes);
}

/**
 * The schema of a list's cursor, which says where a page ended: opaque text to whoever reads the API,
 * that of `cursor.wire.ts`, and the values the list is ordered by to the server, each by its own schema. A
 * text that is none, or whose values their schemas refuse, does not read.
 */
export const cursorOf = <Position extends z.ZodObject & JsonSchema>(
  position: Position,
): z.ZodCodec<z.ZodString, Position> =>
  z.codec(wire.cursorOf(position), position, {
    decode: (text, context) => {
      try {
        const json = decodeBase64Url(text);
        return jsonOf(json) as z.input<Position>;
      } catch {
        const message = 'The cursor does not read.';
        context.issues.push({ code: 'custom', message, input: text });
        return z.NEVER;
      }
    },
    encode: (at) => encodeBase64Url(JSON.stringify(at)),
  });
