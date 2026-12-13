import { z } from 'zod';
import * as wire from './cursor.wire.js';
import type { JsonSchema } from '#src/lib/http/types.js';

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

/** The text, or null where its length is no base64url's: `atob` and the decoder throw on what else is none. */
function decodeBase64Url(text: string): string | null {
  if (text.length % 4 === 1) return null;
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
 * The schema of a list's cursor, which says where a page ended, for the example's list of films: opaque text to whoever reads the API,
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
        // A text with a NUL is refused here: PostgreSQL has none, and refuses a query that is given one.
        if (json !== null)
          return JSON.parse(json, (_, value: unknown) => {
            if (typeof value === 'string' && value.includes('\0'))
              throw new Error('A text has a NUL.');
            return value;
          }) as z.input<Position>;
      } catch {
        // It does not read, as below.
      }
      const message = 'The cursor does not read.';
      context.issues.push({ code: 'custom', message, input: text });
      return z.NEVER;
    },
    encode: (at) => encodeBase64Url(JSON.stringify(at)),
  });
