/** A stand-in for the service that has the reviews, on 127.0.0.1, which answers as a test says. */
import { once } from 'node:events';
import { createServer } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

export type StandIn = {
  readonly url: string;
  /** The path and query of each request it was sent. */
  readonly asked: readonly string[];
  readonly answers: (how: (response: ServerResponse) => void) => void;
  readonly stop: () => Promise<void>;
};

export async function reviewsStandIn(): Promise<StandIn> {
  const asked: string[] = [];
  let answer: (response: ServerResponse) => void = (response) => {
    response.end();
  };
  const server = createServer((request: IncomingMessage, response) => {
    asked.push(request.url ?? '');
    answer(response);
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${String(port)}`,
    asked,
    answers: (how) => {
      answer = how;
    },
    stop: async () => {
      const closed = once(server, 'close');
      server.close();
      server.closeAllConnections();
      await closed;
    },
  };
}
