import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { z } from 'zod';
import { events, isEvents, sending } from '../../../../src/lib/http/events.js';

const moment = z.codec(z.iso.datetime(), z.date(), {
  decode: (text) => new Date(text),
  encode: (held) => held.toISOString(),
});
const price = z.object({ at: moment, cents: z.number() });
const AT = new Date(Date.UTC(2026, 0, 2));

describe('an answer that goes on', () => {
  const text = new TextDecoder();
  const read = async (stream: ReadableStream<Uint8Array>) =>
    text.decode((await stream.getReader().read()).value);

  test('is declared by the schema of each event’s data, and known from a schema', () => {
    const declared = events(price);
    assert.deepEqual(declared, { event: price, quietMs: 15_000 });
    assert.ok(isEvents(declared));
    assert.ok(!isEvents(z.object({ event: z.string(), quietMs: z.number() })));
    assert.ok(!isEvents(null));
  });

  test('sends each event as it is given, its data written by the schema, and ends where they do', async () => {
    async function* given() {
      yield { data: { at: AT, cents: 5 } };
      yield { data: { at: AT, cents: 7 }, event: 'price', id: '2' };
    }
    const sent = sending(events(price), given(), () => undefined);
    assert.equal(
      await new Response(sent).text(),
      'data: {"at":"2026-01-02T00:00:00.000Z","cents":5}\n\n' +
        'event: price\nid: 2\ndata: {"at":"2026-01-02T00:00:00.000Z","cents":7}\n\n',
    );
  });

  test('says nothing, as often as it is set to, while there is no event, which no listener hears', async () => {
    let give = (): void => undefined;
    async function* given() {
      await new Promise<void>((resolve) => {
        give = resolve;
      });
      yield { data: { at: AT, cents: 5 } };
    }
    const sent = sending(
      events(price, { quietMs: 10 }),
      given(),
      () => undefined,
    );
    const reader = sent.getReader();
    assert.equal(text.decode((await reader.read()).value), ':\n\n');
    give();
    let heard = '';
    while (!heard.includes('data:'))
      heard += text.decode((await reader.read()).value);
    assert.match(heard, /^(:\n\n)*data: \{.*\}\n\n$/);
    await reader.cancel();
  });

  test('tells where nobody reads any more, and what gave the events is ended', async () => {
    const gone = new AbortController();
    let ended = false;
    async function* given() {
      try {
        yield { data: { at: AT, cents: 5 } };
        await new Promise((resolve) => {
          gone.signal.addEventListener('abort', resolve);
        });
      } finally {
        ended = true;
      }
    }
    const sent = sending(events(price), given(), () => {
      gone.abort();
    });
    const reader = sent.getReader();
    await reader.read();
    const waiting = reader.read();
    await reader.cancel();
    await waiting;
    await wait(1);
    assert.ok(gone.signal.aborted && ended);
  });

  test('ends once the program is stopping, and what gave the events is ended', async () => {
    const stopped = new AbortController();
    const gone = new AbortController();
    async function* given() {
      yield { data: { at: AT, cents: 5 } };
      await new Promise((resolve) => {
        gone.signal.addEventListener('abort', resolve);
      });
    }
    const sent = sending(
      events(price),
      given(),
      () => {
        gone.abort();
      },
      stopped.signal,
    );
    const reader = sent.getReader();
    assert.equal((await reader.read()).done, false);
    const next = reader.read();
    stopped.abort();
    assert.equal((await next).done, true);
    assert.ok(gone.signal.aborted);
    // One that is asked for while it stops has none to give.
    const late = sending(
      events(price),
      given(),
      () => undefined,
      stopped.signal,
    );
    assert.equal((await late.getReader().read()).done, true);
  });

  test('fails where an event is not what the schema writes, or its name is more than a line', async () => {
    async function* unfit() {
      yield await Promise.resolve({ data: { at: 'then', cents: 5 } });
    }
    await assert.rejects(
      read(sending(events(price), unfit(), () => undefined)),
    );
    async function* named() {
      yield await Promise.resolve({
        data: { at: AT, cents: 5 },
        event: 'a\nb',
      });
    }
    await assert.rejects(
      read(sending(events(price), named(), () => undefined)),
      /one line/,
    );
  });
});
