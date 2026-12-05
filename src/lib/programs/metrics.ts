import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Gauge, Histogram, Registry, collectDefaultMetrics } from 'prom-client';
import type { Answered } from './types.js';

/**
 * What a program measures of itself, in the format Prometheus reads: how long each request took, by its
 * method, its route and its status, what Node says of the process, and whatever else is counted of it. It is
 * served by itself, on a port of its own, so that who may ask the API need not be who may read these.
 */
export function metrics() {
  const registry = new Registry();
  collectDefaultMetrics({ register: registry });
  const requests = new Histogram({
    name: 'http_server_request_duration_seconds',
    help: 'How long a request took to answer.',
    labelNames: ['method', 'route', 'status'],
    buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10],
    registers: [registry],
  });
  return {
    /** Counts a request that was answered. */
    answered: ({ method, route, status, ms }: Answered): void => {
      requests.observe({ method, route, status }, ms / 1000);
    },
    /** Has a number read each time the metrics are: `counted('db_pool_waiting', 'Requests waiting ...', read)`. */
    counted: (name: string, help: string, read: () => number): void => {
      new Gauge({
        name,
        help,
        registers: [registry],
        collect() {
          this.set(read());
        },
      });
    },
    /** All of it, as text. */
    text: (): Promise<string> => registry.metrics(),
    /** Serves it at `/metrics`, and nothing else; gives the port it listens on, and what ends it. */
    serve: async ({
      host,
      port,
    }: {
      readonly host: string;
      readonly port: number;
    }): Promise<{
      readonly port: number;
      readonly close: () => Promise<void>;
    }> => {
      const server = createServer((request, response) => {
        if (request.method !== 'GET' || request.url !== '/metrics') {
          response.writeHead(404).end();
          return;
        }
        void registry.metrics().then((text) => {
          response.writeHead(200, { 'Content-Type': registry.contentType });
          response.end(text);
        });
      });
      await new Promise<void>((resolve, reject) => {
        server.once('error', reject).listen(port, host, resolve);
      });
      return {
        port: (server.address() as AddressInfo).port,
        close: () =>
          new Promise((resolve) => {
            server.close(() => {
              resolve();
            });
          }),
      };
    },
  };
}
