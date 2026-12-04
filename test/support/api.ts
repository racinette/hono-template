/** The API over a database of its own, which it reads and writes as the roles it has. */
import type { OpenAPIHono } from '@hono/zod-openapi';
import { pino } from 'pino';
import { api } from '../../src/app.ts';
import { connect } from '../../src/database/connect.ts';
import { testDatabase } from './database.ts';
import type { TestDatabase } from './database.ts';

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
  /** The message of each error it has logged. */
  readonly errors: readonly string[];
  readonly drop: () => Promise<void>;
};

/** With the project's endpoints, or others of the test's own. */
export async function apiDatabase(
  routes?: Parameters<typeof api>[0]['routes'],
): Promise<ApiDatabase> {
  const database = await testDatabase();
  const errors: string[] = [];
  const log = pino(
    { level: 'error' },
    {
      write: (line: string) => {
        const { err } = JSON.parse(line) as { err: { message: string } };
        errors.push(err.message);
      },
    },
  );
  const reader = connect(database.readerUrl, { log });
  const writer = connect(database.writerUrl, { log });
  const app = api({ reader, writer, log, ...(routes && { routes }) });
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
    errors,
    drop: async () => {
      await reader.destroy();
      await writer.destroy();
      await database.drop();
    },
  };
}
