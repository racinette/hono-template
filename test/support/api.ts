/** The API over a database of its own, which it reads and writes as the roles it has. */
import type { OpenAPIHono } from '@hono/zod-openapi';
import { pino } from 'pino';
import { api } from '../../src/app.ts';
import type { Dependencies } from '../../src/types.ts';
import { testDatabase } from './database.ts';
import type { TestDatabase } from './database.ts';
import { made } from './dependencies.ts';

type Line = {
  readonly level: number;
  readonly msg: string;
  readonly err?: { readonly message: string };
};

export type ApiDatabase = {
  readonly database: TestDatabase;
  readonly app: OpenAPIHono;
  /** Asks the API, with a body as JSON where one is given. */
  readonly ask: (
    method: string,
    path: string,
    body?: unknown,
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
  const { dependencies, close } = made(log, {
    READER_DATABASE_URL: database.readerUrl,
    WRITER_DATABASE_URL: database.writerUrl,
  });
  const app = api({ ...dependencies, ...own }, routes);
  return {
    database,
    app,
    ask: async (method, path, body) => {
      const response = await app.request(path, {
        method,
        ...(body !== undefined && {
          body: JSON.stringify(body),
          headers: { 'Content-Type': 'application/json' },
        }),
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
