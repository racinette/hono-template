/** The API over a database of its own, which it reads as the read-only role. */
import type { OpenAPIHono } from '@hono/zod-openapi';
import { api } from '../../src/app.ts';
import { logger } from '../../src/bin/shared/log.ts';
import { connect } from '../../src/database/connect.ts';
import { testDatabase } from './database.ts';
import type { TestDatabase } from './database.ts';

export type ApiDatabase = {
  readonly database: TestDatabase;
  readonly app: OpenAPIHono;
  readonly drop: () => Promise<void>;
};

export async function apiDatabase(): Promise<ApiDatabase> {
  const database = await testDatabase();
  const log = logger('silent');
  const reader = connect(database.readerUrl, { log });
  return {
    database,
    app: api({ db: reader, log }),
    drop: async () => {
      await reader.destroy();
      await database.drop();
    },
  };
}
