import { z } from 'zod';
import type { Event, Events, JsonSchema } from './types.js';

/**
 * Declares an answer that goes on, as server-sent events: `answers: { 200: events(priceSchema) }`. The handler
 * gives them as they come, `reply(200, prices(signal))`, of an `async function*` that yields `{ data }`, with
 * an `id` or an `event` where it has them; each is written by the schema, and sent as it is yielded. The
 * answer ends where the function does, and the function is ended where nobody listens any more: `signal`
 * says so, for what it waits on.
 */
export const events = <Schema extends JsonSchema>(
  event: Schema,
  { quietMs = 15_000 }: { readonly quietMs?: number } = {},
): Events<Schema> => ({ event, quietMs });

/** Whether a status is answered so. */
export const isEvents = (schema: object | null): schema is Events =>
  schema !== null && 'event' in schema && 'quietMs' in schema;

/** A line of an event, which is one line. */
function line(name: string, value: string): string {
  if (/[\r\n]/.test(value))
    throw new Error(`The ${name} of an event is one line.`);
  return `${name}: ${value}\n`;
}

/**
 * The events as they are sent, each as it is given; `stop` is called where nobody reads them any more, and
 * what gives them is then ended. They end too once `stopped` says the program is stopping, so that a listener
 * holds it up no longer than a request does.
 */
export function sending(
  { event: schema, quietMs }: Events,
  given: AsyncIterable<Event<unknown>>,
  stop: () => void,
  stopped?: AbortSignal,
): ReadableStream<Uint8Array> {
  const text = new TextEncoder();
  const each = given[Symbol.asyncIterator]();
  let quiet: ReturnType<typeof setInterval> | undefined;
  let over = false;
  let end = (): void => undefined;
  /** Nothing more is sent, and what gave the events is told, once. */
  const ended = (): boolean => {
    if (over) return false;
    over = true;
    clearInterval(quiet);
    stopped?.removeEventListener('abort', end);
    stop();
    // It ends once what it waits on does, which `stop` has told.
    void each.return?.().catch(() => undefined);
    return true;
  };
  return new ReadableStream<Uint8Array>({
    start(controller) {
      // A comment, which no listener hears.
      quiet = setInterval(() => {
        controller.enqueue(text.encode(':\n\n'));
      }, quietMs);
      // Node waits on no such timer; a browser, which `npm run build:wire` compiles this for too, has no unref.
      (quiet as { unref?: () => void }).unref?.();
      end = () => {
        if (ended()) controller.close();
      };
      if (stopped?.aborted === true) end();
      else stopped?.addEventListener('abort', end, { once: true });
    },
    async pull(controller) {
      try {
        const next = await each.next();
        if (over) return;
        if (next.done === true) {
          end();
          return;
        }
        const { data, event, id } = next.value;
        controller.enqueue(
          text.encode(
            `${event === undefined ? '' : line('event', event)}${
              id === undefined ? '' : line('id', id)
            }data: ${JSON.stringify(z.encode(schema, data))}\n\n`,
          ),
        );
      } catch (error) {
        if (ended()) controller.error(error);
      }
    },
    cancel() {
      ended();
    },
  });
}
