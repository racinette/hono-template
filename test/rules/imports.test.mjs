/** What each folder may import: what it needs is accepted, and what is another's is not. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as app from '../../espalier/src/app.ts.mjs';
import * as client from '../../espalier/src/clients/[service@kebab]/client.ts.mjs';
import * as clientSchema from '../../espalier/src/clients/[service@kebab]/schema.ts.mjs';
import * as clientTypes from '../../espalier/src/clients/[service@kebab]/types.ts.mjs';
import * as database from '../../espalier/src/database/[...path]/below-all.mjs';
import * as library from '../../espalier/src/lib/http/[...path]/library.mjs';
import * as queries from '../../espalier/src/routes/[segment]+/queries.ts.mjs';
import * as route from '../../espalier/src/routes/[segment]+/route.ts.mjs';
import * as schema from '../../espalier/src/routes/[segment]+/schema.ts.mjs';
import * as endpointTypes from '../../espalier/src/routes/[segment]+/types.ts.mjs';
import * as sharedFunction from '../../espalier/src/shared/functions/[function@camel].ts.mjs';
import * as own from '../../espalier/src/lib/[...path]/own.mjs';
import * as methods from '../../espalier/src/methods.ts.mjs';
import * as sharedQuery from '../../espalier/src/shared/queries/[query@camel].ts.mjs';
import * as sharedSchema from '../../espalier/src/shared/schemas/[subject@camel].ts.mjs';
import * as stored from '../../espalier/src/shared/schemas/stored.ts.mjs';
import * as sharedSql from '../../espalier/src/shared/sql/[function@camel].ts.mjs';
import * as context from '../../espalier/src/types.ts.mjs';
import { saidOf, says } from './rules.mjs';

const ENDPOINT = 'src/routes/api/orders/[order]/GET';
const segment = ['api', 'orders', '[order]', 'GET'];

/** A folder's rule, what its files export beside their imports, and each import as accepted or refused. */
const FOLDERS = [
  {
    rule: route,
    path: `${ENDPOINT}/route.ts`,
    captures: { segment },
    body: 'export const route = GET({});',
    accepts: [
      "import { answerSchema } from './schema.ts';",
      "import { totalOf } from './queries.ts';",
      "import { reply } from '#src/lib/http/reply.ts';",
      "import { GET } from '#src/methods.ts';",
      "import { orderOf } from '#src/shared/queries/orderOf.ts';",
      "import { orderNumber } from '#src/database/domains.ts';",
    ],
    refuses: [
      "import { createClient } from 'a-package';",
      "import type { Client } from 'a-package';",
      "import { changeOrder } from '#src/routes/api/orders/[order]/PATCH/queries.ts';",
      "import { sentOrders } from '#src/routes/api/orders/sent/GET/queries.ts';",
      "import { reviews } from '#src/clients/reviews/client.ts';",
      "import { connect } from '#src/lib/database/connect.ts';",
      "import { arrayOf } from '#src/shared/sql/arrayOf.ts';",
      "import type { Kysely } from 'kysely';",
      "import { logger } from '#src/lib/programs/log.ts';",
    ],
  },
  {
    rule: queries,
    path: `${ENDPOINT}/queries.ts`,

    accepts: [
      "import type { Body } from './types.ts';",
      "import type { Reader } from '#src/database/types.ts';",
      "import { orderNumber } from '#src/database/domains.ts';",
      "import { arrayOf } from '#src/shared/sql/arrayOf.ts';",
      "import type { Headers } from '#src/lib/http/types.ts';",
      "import type { NotNull } from 'kysely';",
    ],
    refuses: [
      "import { bodySchema } from './schema.ts';",
      "import { connect } from '#src/lib/database/connect.ts';",
      "import type { Reviews } from '#src/clients/reviews/types.ts';",
      "import { reply } from '#src/lib/http/reply.ts';",
      "import type { Context } from 'hono';",
      "import { createClient } from 'a-package';",
      "import { cors } from 'hono/cors';",
      "import { sentOrders } from '#src/routes/api/orders/sent/GET/queries.ts';",
    ],
  },
  {
    rule: schema,
    path: `${ENDPOINT}/schema.ts`,
    captures: { segment: ['api', 'orders', '[order]', 'GET'] },
    body: 'export const paramsSchema = z.object({ order: z.string() });',

    accepts: [
      "import { z } from 'zod';",
      "import type { JsonSchema } from '#src/lib/http/types.ts';",
      "import { cursorOf } from '#src/lib/http/cursor.ts';",
      "export { orderSchema as answerSchema } from '#src/shared/schemas/orders.ts';",
    ],
    refuses: [
      "import { orderNumber } from '#src/database/domains.ts';",
      "export { answerSchema } from '#src/routes/api/orders/[order]/items/GET/schema.ts';",
      "import { parse } from 'a-package';",
    ],
  },
  {
    rule: endpointTypes,
    path: `${ENDPOINT}/types.ts`,

    accepts: [
      "import type { z } from 'zod';",
      "import type { answerSchema } from './schema.ts';",
    ],
    refuses: [
      "import { answerSchema } from './schema.ts';",
      "import type { OrderNumber } from '#src/database/types.ts';",
    ],
  },
  {
    rule: context,
    path: 'src/types.ts',

    accepts: [
      "import type { Logger } from 'pino';",
      "import type { Reviews } from './clients/reviews/types.ts';",
      "import type { Pool } from './database/types.ts';",
    ],
    refuses: [
      "import { reviews } from './clients/reviews/client.ts';",
      "import type { Reply } from './lib/http/types.ts';",
      "import type { Client } from 'a-package';",
    ],
  },
  {
    rule: client,
    path: 'src/clients/price-list/client.ts',
    captures: { service: 'price-list' },
    body: 'export const priceList = () => ({});',
    accepts: [
      "import { answerSchema } from './schema.ts';",
      "import { method } from '#src/lib/clients/method.ts';",
      "import type { PriceList } from './types.ts';",
      "import { createClient } from 'a-package';",
    ],
    refuses: [
      "import { reviews } from '#src/clients/reviews/client.ts';",
      "import { connect } from '#src/lib/database/connect.ts';",
      "import { orderOf } from '#src/shared/queries/orderOf.ts';",
    ],
  },
  {
    rule: clientSchema,
    path: 'src/clients/price-list/schema.ts',

    accepts: [
      "import { z } from 'zod';",
      "import type { JsonSchema } from '#src/lib/http/types.ts';",
    ],
    refuses: [
      "import { momentSchema } from '#src/shared/schemas/stored.ts';",
      "import { parse } from 'a-package';",
    ],
  },
  {
    rule: clientTypes,
    path: 'src/clients/price-list/types.ts',

    accepts: [
      "import type { answerSchema } from './schema.ts';",
      "import type { ClientMethod } from '#src/lib/clients/types.ts';",
    ],
    refuses: ["import type { Reviews } from '#src/clients/reviews/types.ts';"],
  },
  {
    rule: app,
    path: 'src/app.ts',
    body: 'export function api() {}',
    accepts: [
      "import { server } from './lib/http/server.ts';",
      "import { routes } from './routes.gen.ts';",
      "import type { Reader } from './database/types.ts';",
      "import type { Dependencies } from './types.ts';",
    ],
    refuses: [
      "import { connect } from './lib/database/connect.ts';",
      "import { reviews } from './clients/reviews/client.ts';",
      "import { route } from './routes/api/status/GET/route.ts';",
      "import { createClient } from 'a-package';",
      "import { logger } from '#src/lib/programs/log.ts';",
    ],
  },
  {
    rule: library,
    path: 'src/lib/http/page.ts',

    accepts: [
      "import { cursorOf } from './cursor.ts';",
      "import { STATUS_CODES } from 'node:http';",
      "import { cors } from 'hono/cors';",
      "import { OpenAPIHono } from '@hono/zod-openapi';",
      "import type { Kysely } from 'kysely';",
    ],
    refuses: ["import { parse } from 'a-package';"],
  },
  {
    rule: own,
    path: 'src/lib/http/page.ts',

    accepts: [
      "import { cursorOf } from './cursor.ts';",
      "import type { Pool } from '#src/lib/database/types.ts';",
      "import { parse } from 'a-package';",
    ],
    refuses: [
      "import type { Reader } from '#src/database/types.ts';",
      "import type { Context } from '#src/types.ts';",
      "import { GET } from '#src/methods.ts';",
      "import { configSchema } from '#src/config.ts';",
    ],
  },
  {
    rule: methods,
    path: 'src/methods.ts',

    accepts: [
      "import { methods } from './lib/http/methods.ts';",
      "import type { Context } from './types.ts';",
      "import type { Writer } from './database/types.ts';",
      "import { orderOf } from '#src/shared/queries/orderOf.ts';",
    ],
    refuses: [
      "import { connect } from '#src/lib/database/connect.ts';",
      "import { sentOrders } from '#src/routes/api/orders/sent/GET/queries.ts';",
      "import type { Kysely } from 'kysely';",
      "import { z } from 'zod';",
    ],
  },
  {
    rule: sharedFunction,
    path: 'src/shared/functions/summaryOf.ts',
    captures: { function: 'summaryOf' },
    body: 'export const summaryOf = 1;',
    accepts: [
      "import { reply } from '#src/lib/http/reply.ts';",
      "import { orderOf } from '#src/shared/queries/orderOf.ts';",
      "import type { Context } from '#src/types.ts';",
      "import type { Reviews } from '#src/clients/reviews/types.ts';",
      "import { createHash } from 'node:crypto';",
    ],
    refuses: [
      "import { createClient } from 'a-package';",
      "import { connect } from '#src/lib/database/connect.ts';",
      "import { reviews } from '#src/clients/reviews/client.ts';",
      "import { sentOrders } from '#src/routes/api/orders/sent/GET/queries.ts';",
      "import { api } from '#src/app.ts';",
    ],
  },
  {
    rule: sharedQuery,
    path: 'src/shared/queries/orderOf.ts',
    captures: { query: 'orderOf' },
    body: 'export function orderOf() {}',
    accepts: [
      "import { arrayOf } from '#src/shared/sql/arrayOf.ts';",
      "import type { Reader } from '#src/database/types.ts';",
    ],
    refuses: [
      "import { reply } from '#src/lib/http/reply.ts';",
      "import { connect } from '#src/lib/database/connect.ts';",
      "import { cors } from 'hono/cors';",
      "import { createClient } from 'a-package';",
    ],
  },
  {
    rule: sharedSql,
    path: 'src/shared/sql/arrayOf.ts',
    captures: { function: 'arrayOf' },
    body: 'export const arrayOf = 1;',
    accepts: ["import { sql } from 'kysely';"],
    refuses: ["import type { OrderNumber } from '#src/database/types.ts';"],
  },
  {
    rule: sharedSchema,
    path: 'src/shared/schemas/orders.ts',

    accepts: [
      "import { cursorOf } from '#src/lib/http/cursor.ts';",
      "import { momentSchema } from '#src/shared/schemas/stored.ts';",
      "import type { JsonSchema } from '#src/lib/http/types.ts';",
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
      "import type { OrderNumber } from '#src/database/types.ts';",
      "import { gunzipSync } from 'node:zlib';",
    ],
    refuses: [
      "import { orderOf } from '#src/shared/queries/orderOf.ts';",
      "import { parse } from 'a-package';",
    ],
  },
  {
    rule: database,
    path: 'src/database/domains.ts',

    accepts: [
      "import pg from 'pg';",
      "import type { DB } from './types.gen.ts';",
      "import type { Reader } from '#src/lib/database/types.ts';",
    ],
    refuses: [
      "import { summaryOf } from '#src/shared/functions/summaryOf.ts';",
      "import type { Json } from '#src/lib/http/types.ts';",
      "import { connect } from '#src/lib/database/connect.ts';",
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
