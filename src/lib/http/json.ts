import { z } from 'zod';
import { isEvents } from './events.js';
import { isStreaming } from './streamed.js';
import type { Answers, Reply } from './types.js';

/**
 * JSON as a request gives it. Throws where the text is none, and where a text in it has a NUL: Postgres has
 * no text with one, and refuses a query that is given it.
 */
export const jsonOf = (text: string): unknown =>
  JSON.parse(text, (_, value: unknown) => {
    if (typeof value === 'string' && value.includes('\0'))
      throw new Error('A text has a NUL.');
    return value;
  });

/** An answer's body as it is sent, by the schema its status is declared with. Throws where the schema refuses it. */
export function textOf(
  answers: Answers,
  { status, body }: Reply<Answers>,
): string | null {
  const schema = answers[status];
  if (schema === undefined)
    throw new Error(`The status ${String(status)} is not declared.`);
  if (isStreaming(schema) || isEvents(schema))
    throw new Error(`The status ${String(status)} is no JSON.`);
  return schema === null ? null : JSON.stringify(z.encode(schema, body));
}
