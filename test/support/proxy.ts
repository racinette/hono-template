/**
 * A TCP proxy in front of the database, for a test to cut it off: on 127.0.0.1, at one port as long as
 * it lives, so that what is connected through it finds it again.
 */
import { once } from 'node:events';
import { connect, createServer } from 'node:net';
import type { AddressInfo, Socket } from 'node:net';

export type Proxy = {
  /** A URL of the database's, through the proxy. */
  readonly through: (url: string) => string;
  /** Ends every connection and refuses new ones, as a database that is stopped. */
  readonly shut: () => Promise<void>;
  /** Takes connections again. */
  readonly open: () => Promise<void>;
  /** Passes nothing on and ends nothing, as a network that is cut; connections are still taken, and not answered. */
  readonly freeze: () => void;
  /** Ends the connection whose client next sends this text once the database has it, so that its answer is lost. */
  readonly loseAnswerTo: (text: string) => void;
};

/** In front of the server a URL names. */
export async function proxyTo(url: string): Promise<Proxy> {
  const { hostname, port: upstream } = new URL(url);
  const sockets = new Set<Socket>();
  let frozen = false;
  let losing: string | null = null;
  const server = createServer((client) => {
    const database = connect(Number(upstream), hostname);
    for (const [from, to] of [
      [client, database],
      [database, client],
    ] as const) {
      sockets.add(from);
      from.on('data', (data) => {
        if (from === client && losing !== null && data.includes(losing)) {
          losing = null;
          // The database reads what was sent, then that the client is gone.
          database.end(data);
          client.destroy();
        } else if (to.writable) to.write(data);
      });
      from.on('error', () => undefined);
      from.on('close', () => {
        sockets.delete(from);
        to.end();
      });
      if (frozen) from.pause();
    }
  });
  const open = async (port: number) => {
    server.listen(port, '127.0.0.1');
    await once(server, 'listening');
  };
  await open(0);
  const { port } = server.address() as AddressInfo;
  return {
    through: (to) => {
      const through = new URL(to);
      through.hostname = '127.0.0.1';
      through.port = String(port);
      return through.toString();
    },
    shut: async () => {
      frozen = false;
      const closed = once(server, 'close');
      server.close();
      for (const socket of sockets) socket.destroy();
      await closed;
    },
    open: () => open(port),
    freeze: () => {
      frozen = true;
      for (const socket of sockets) socket.pause();
    },
    loseAnswerTo: (text) => {
      losing = text;
    },
  };
}
