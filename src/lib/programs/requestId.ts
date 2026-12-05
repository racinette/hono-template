import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';

const answering = new AsyncLocalStorage<string>();

/** An id as a caller may give it: what a log and a header hold as it is. */
const GIVEN = /^[\w.-]{1,64}$/;

/** The id of the request being answered, by which its lines of the log are found; undefined outside of one. */
export const requestId = (): string | undefined => answering.getStore();

/**
 * Runs what answers a request under its id: the one it came with, where that is one, so that a caller's own
 * id finds its lines, and otherwise a new one.
 */
export const underId = <Answer>(
  given: string | undefined,
  answer: (id: string) => Answer,
): Answer => {
  const id = given !== undefined && GIVEN.test(given) ? given : randomUUID();
  return answering.run(id, () => answer(id));
};
