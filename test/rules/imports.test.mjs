/** What each folder may import: what it needs is accepted, and what is another's is not. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as app from '../../espalier/src/app.ts.mjs';
import * as database from '../../espalier/src/database/[...path]/below-all.mjs';
import * as library from '../../espalier/src/http/[...path]/library.mjs';
import * as queries from '../../espalier/src/routes/[segment]+/queries.ts.mjs';
import * as route from '../../espalier/src/routes/[segment]+/route.ts.mjs';
import * as schema from '../../espalier/src/routes/[segment]+/schema.ts.mjs';
import * as sharedFunction from '../../espalier/src/shared/functions/[function@camel].ts.mjs';
import * as sharedQuery from '../../espalier/src/shared/queries/[query@camel].ts.mjs';
import * as sharedSchema from '../../espalier/src/shared/schemas/[subject@camel].ts.mjs';
import * as stored from '../../espalier/src/shared/schemas/stored.ts.mjs';
import * as sharedSql from '../../espalier/src/shared/sql/[function@camel].ts.mjs';
import { saidOf, says } from './rules.mjs';

const ENDPOINT = 'src/routes/api/orders/[order]';
const segment = ['api', 'orders', '[order]'];

/** A folder's rule, what its files export beside their imports, and each import as accepted or refused. */
const FOLDERS = [
  {
    rule: route,
    path: `${ENDPOINT}/route.ts`,
    captures: { segment },
    body: 'export const route = endpoint({});',
    accepts: [
      "import { orderSchema } from './schema.ts';",
      "import { totalOf } from './queries.ts';",
      "import { reply } from '#src/http/endpoint.ts';",
      "import { orderOf } from '#src/shared/queries/orderOf.ts';",
      "import { orderNumber } from '#src/database/domains.ts';",
      "import { parse } from 'a-package';",
    ],
    refuses: [
      "import { itemsOf } from './items/queries.ts';",
      "import { sentOrders } from '#src/routes/api/orders/sent/queries.ts';",
      "import type { Database } from '#src/database/connect.ts';",
      "import { arrayOf } from '#src/shared/sql/arrayOf.ts';",
      "import type { Kysely } from 'kysely';",
      "import { logger } from '#src/bin/shared/log.ts';",
    ],
  },
  {
    rule: queries,
    path: `${ENDPOINT}/queries.ts`,
    accepts: [
      "import type { Order } from './schema.ts';",
      "import type { Database } from '#src/database/connect.ts';",
      "import { orderNumber } from '#src/database/domains.ts';",
      "import { arrayOf } from '#src/shared/sql/arrayOf.ts';",
      "import type { Headers } from '#src/http/endpoint.ts';",
      "import type { NotNull } from 'kysely';",
    ],
    refuses: [
      "import { orderSchema } from './schema.ts';",
      "import { connect } from '#src/database/connect.ts';",
      "import { reply } from '#src/http/endpoint.ts';",
      "import type { Context } from 'hono';",
      "import { cors } from 'hono/cors';",
      "import { sentOrders } from '#src/routes/api/orders/sent/queries.ts';",
    ],
  },
  {
    rule: schema,
    path: `${ENDPOINT}/schema.ts`,
    accepts: [
      "import { z } from 'zod';",
      "import type { JsonSchema } from '#src/http/schemas.ts';",
      "import { cursorOf } from '#src/http/cursor.ts';",
      "export { ordersSchema } from '#src/shared/schemas/orders.ts';",
    ],
    refuses: [
      "import { orderNumber } from '#src/database/domains.ts';",
      "export { itemsSchema } from '#src/routes/api/orders/[order]/items/schema.ts';",
      "import { parse } from 'a-package';",
    ],
  },
  {
    rule: app,
    path: 'src/app.ts',
    body: 'export function api() {}',
    accepts: [
      "import { server } from './http/server.ts';",
      "import { routes } from './routes.gen.ts';",
      "import type { Database } from './database/connect.ts';",
    ],
    refuses: [
      "import { connect } from './database/connect.ts';",
      "import { route } from './routes/api/status/route.ts';",
      "import { logger } from '#src/bin/shared/log.ts';",
    ],
  },
  {
    rule: library,
    path: 'src/http/page.ts',
    accepts: [
      "import { cursorOf } from './cursor.ts';",
      "import { STATUS_CODES } from 'node:http';",
      "import { cors } from 'hono/cors';",
      "import { OpenAPIHono } from '@hono/zod-openapi';",
      "import type { Kysely } from 'kysely';",
    ],
    refuses: [
      "import type { Database } from '#src/database/connect.ts';",
      "import { endpoint } from '#src/shared/functions/endpoint.ts';",
      "import { parse } from 'a-package';",
    ],
  },
  {
    rule: sharedFunction,
    path: 'src/shared/functions/summaryOf.ts',
    captures: { function: 'summaryOf' },
    body: 'export const summaryOf = 1;',
    accepts: [
      "import { reply } from '#src/http/endpoint.ts';",
      "import { orderOf } from '#src/shared/queries/orderOf.ts';",
      "import type { Database } from '#src/database/connect.ts';",
    ],
    refuses: [
      "import { connect } from '#src/database/connect.ts';",
      "import { sentOrders } from '#src/routes/api/orders/sent/queries.ts';",
      "import { api } from '#src/app.ts';",
    ],
  },
  {
    rule: sharedQuery,
    path: 'src/shared/queries/orderOf.ts',
    captures: { query: 'orderOf' },
    body: 'export function orderOf() {}',
    accepts: ["import { arrayOf } from '#src/shared/sql/arrayOf.ts';"],
    refuses: [
      "import { reply } from '#src/http/endpoint.ts';",
      "import { connect } from '#src/database/connect.ts';",
      "import { cors } from 'hono/cors';",
    ],
  },
  {
    rule: sharedSql,
    path: 'src/shared/sql/arrayOf.ts',
    captures: { function: 'arrayOf' },
    body: 'export const arrayOf = 1;',
    accepts: ["import { sql } from 'kysely';"],
    refuses: ["import type { OrderNumber } from '#src/database/domains.ts';"],
  },
  {
    rule: sharedSchema,
    path: 'src/shared/schemas/orders.ts',
    accepts: [
      "import { cursorOf } from '#src/http/cursor.ts';",
      "import { momentSchema } from '#src/shared/schemas/stored.ts';",
    ],
    refuses: [
      "import { summaryOf } from '#src/shared/functions/summaryOf.ts';",
      "import { gunzipSync } from 'node:zlib';",
    ],
  },
  {
    rule: stored,
    path: 'src/shared/schemas/stored.ts',
    accepts: [
      "import { orderNumber } from '#src/database/domains.ts';",
      "import { gunzipSync } from 'node:zlib';",
    ],
    refuses: [
      "import { orderOf } from '#src/shared/queries/orderOf.ts';",
      "import { parse } from 'a-package';",
    ],
  },
  {
    rule: database,
    path: 'src/database/connect.ts',
    accepts: [
      "import pg from 'pg';",
      "import type { DB } from './types.gen.ts';",
    ],
    refuses: [
      "import { summaryOf } from '#src/shared/functions/summaryOf.ts';",
      "import type { Cursor } from '#src/http/cursor.ts';",
    ],
  },
];

for (const { rule, path, captures, body = '', accepts, refuses } of FOLDERS)
  test(`what ${path} may import`, async () => {
    const said = await saidOf(rule, path, [...accepts, body].join('\n'), {
      captures,
    });
    assert.deepEqual(said, []);
    for (const each of refuses)
      says(
        await saidOf(rule, path, `${each}\n${body}`, { captures }),
        /^(.+ is not imported here|Of .+ only types are imported here)\. [A-Z].+\.$/,
      );
  });

test('an import is found however it is written', async () => {
  const path = `${ENDPOINT}/queries.ts`;
  for (const each of [
    "import '#src/bin/serve.ts';",
    "import * as all from '#src/bin/serve.ts';",
    "import { type Options } from '#src/bin/serve.ts';",
    "export { serve } from '#src/bin/serve.ts';",
    "export * from '#src/bin/serve.ts';",
    "export type Options = import('#src/bin/serve.ts').Options;",
    "export const serve = () => import('#src/bin/serve.ts');",
    "import { serve } from '#src/shared/../bin/serve.ts';",
  ])
    says(await saidOf(queries, path, each), /^src\/bin\/serve\.ts is not/);
  says(
    await saidOf(queries, path, 'export const any = (path) => import(path);'),
    /a path worked out is not imported here/,
  );
});
