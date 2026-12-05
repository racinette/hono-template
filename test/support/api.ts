/** The API over a database of its own. */
import type { OpenAPIHono } from '@hono/zod-openapi';
import { pino } from 'pino';
import { api } from '../../src/app.js';
import type { Dependencies } from '../../src/types.js';
import { testDatabase } from './database.js';
import type { TestDatabase } from './database.js';
import { made } from './dependencies.js';

type Line = {
  readonly level: number;
  readonly msg: string;
  readonly err?: { readonly message: string };
};

export type ApiDatabase = {
  readonly database: TestDatabase;
  readonly app: OpenAPIHono;
  /** Asks the API, with a body as JSON where one is given, and the headers the test says. */
  readonly ask: (
    method: string,
    path: string,
    body?: unknown,
    headers?: Readonly<Record<string, string>>,
  ) => Promise<{
    readonly status: number;
    readonly headers: Response['headers'];
    readonly body: unknown;
  }>;
  /** What it has logged, of warnings and worse. */
  readonly logged: readonly Line[];
  readonly drop: () => Promise<void>;
};

/** With the project's endpoints and clients, or others of the test's own. */
export async function apiDatabase({
  routes,
  ...own
}: Partial<Dependencies> & {
  readonly routes?: Parameters<typeof api>[1];
} = {}): Promise<ApiDatabase> {
  const database = await testDatabase();
  const logged: Line[] = [];
  const log = pino(
    { level: 'warn' },
    {
      write: (line: string) => {
        logged.push(JSON.parse(line) as Line);
      },
    },
  );
  const { dependencies, close } = made(log, { DATABASE_URL: database.url });
  const app = api({ ...dependencies, ...own }, routes);
  return {
    database,
    app,
    ask: async (method, path, body, sent = {}) => {
      const response = await app.request(path, {
        method,
        headers: {
          ...(body !== undefined && { 'Content-Type': 'application/json' }),
          ...sent,
        },
        ...(body !== undefined && { body: JSON.stringify(body) }),
      });
      const { status, headers } = response;
      const text = await response.text();
      const read: unknown = text === '' ? null : JSON.parse(text);
      return { status, headers, body: read };
    },
    logged,
    drop: async () => {
      await close();
      await database.drop();
    },
  };
}
