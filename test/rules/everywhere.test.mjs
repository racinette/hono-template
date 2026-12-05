/** What holds of every file of src/: how it is named, and what is a program's or the builder's alone. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as connections from '../../espalier/src/[...path]/connections.mjs';
import * as given from '../../espalier/src/[...path]/given.mjs';
import * as reads from '../../espalier/src/[...path]/reads.mjs';
import * as sql from '../../espalier/src/[...path]/sql.mjs';
import * as transactions from '../../espalier/src/[...path]/transactions.mjs';
import * as types from '../../espalier/src/[...path]/types.mjs';
import * as written from '../../espalier/src/[...path]/written.mjs';
import * as client from '../../espalier/src/clients/[service@kebab]/client.ts.mjs';
import * as program from '../../espalier/src/bin/[program@kebab].ts.mjs';
import { saidOf, says } from './rules.mjs';

const FILE = 'src/shared/functions/orderOf.ts';

test('only a program reads the environment or makes a log', async () => {
  const reads = 'export const url = process.env.URL;';
  const whole = 'const env = envOf(serveEnvSchema, process.env);';
  const logs = "import { pino } from 'pino';";
  const program = 'src/bin/serve.ts';
  assert.deepEqual(await saidOf(given, program, `${logs}\n${whole}`), []);
  for (const each of [reads, 'const env = process.env;', 'envOf(process.env)'])
    says(
      await saidOf(given, program, each),
      /^A program reads its environment whole and once: envOf/,
    );
  const type = "import type { Logger } from 'pino';";
  assert.deepEqual(await saidOf(given, FILE, type), []);
  for (const each of [
    reads,
    "const url = process['env'].URL;",
    'const { env } = process;',
    'const { env: { URL: url } } = globalThis.process;',
  ])
    says(await saidOf(given, FILE, each), /^A program in src\/bin\/ reads the/);
  assert.deepEqual(await saidOf(given, FILE, 'const { env } = given;'), []);
  says(
    await saidOf(given, FILE, "import { env } from 'node:process';"),
    /^process is for the programs in src\/bin\/\.$/,
  );
  says(await saidOf(given, FILE, logs), /^A program in src\/bin\/ makes the/);
});

test('no write is inside a with, where a GET could make one', async () => {
  const said = (text) =>
    saidOf(reads, 'src/routes/api/orders/GET/queries.ts', text);
  for (const text of [
    "db.with('open', (qb) => qb.selectFrom('orders').select('id')).selectFrom('open').selectAll()",
    "db.insertInto('orders').values(order).returning('id')",
    "tx.with('open', (qb) => qb.selectFrom('orders')).insertInto('archive')",
  ])
    assert.deepEqual(await said(`export const q = (db) => ${text};`), [], text);
  for (const [text, write, how] of [
    [
      "db.with('gone', (qb) => qb.deleteFrom('orders').returningAll()).selectFrom('gone')",
      'deleteFrom',
      'with',
    ],
    [
      "db.withRecursive('made', (qb) => qb.insertInto('orders').values(order))",
      'insertInto',
      'withRecursive',
    ],
    [
      "db.with('a', (qb) => qb.selectFrom('b')).with('c', (qb) => qb.updateTable('orders').set(change))",
      'updateTable',
      'with',
    ],
  ])
    says(
      await said(`export const q = (db) => ${text};`),
      new RegExp(
        `^\\.${write}\\(\\) inside a \\.${how}\\(\\) compiles for a GET too`,
      ),
    );
});

test("Kysely's sql is imported in shared/sql/ and by the migrator", async () => {
  const text = "import { sql } from 'kysely';";
  for (const path of [
    'src/shared/sql/arrayOf.ts',
    'src/lib/database/migrate.ts',
  ])
    assert.deepEqual(await saidOf(sql, path, text), []);
  const others = "import { Kysely } from 'kysely';";
  assert.deepEqual(
    await saidOf(sql, 'src/lib/database/connect.ts', others),
    [],
  );
  for (const each of [
    text,
    "import { sql as raw } from 'kysely';",
    "import * as kysely from 'kysely';",
    "export { sql } from 'kysely';",
  ])
    says(await saidOf(sql, FILE, each), /^Write it with Kysely's builder/);
});

test('a file is imported by its path from src/, and named for what it holds', async () => {
  const ways = "import '#src/lib/http/page.ts';\nimport './summaryOf.ts';";
  assert.deepEqual(await saidOf(written, FILE, ways), []);
  says(
    await saidOf(written, FILE, "import '../queries/orderOf.ts';"),
    /^Import \.\.\/queries\/orderOf\.ts by its path from src\/: #src\/\.\.\.$/,
  );
  for (const name of ['utils.ts', 'helpers.ts', 'common/key.ts'])
    says(
      await saidOf(written, `src/shared/functions/${name}`, ''),
      /could hold anything/,
    );
});

test('a program exports nothing', async () => {
  const path = 'src/bin/serve.ts';
  assert.deepEqual(await saidOf(program, path, 'await serve();'), []);
  says(
    await saidOf(program, path, 'export const config = 1;'),
    /^Nothing imports a program: config belongs where it can be used\.$/,
  );
});

test('a connection is made by a program or a client, and by nothing else', async () => {
  for (const text of [
    "import { STATUS_CODES } from 'node:http';",
    "import type { Pool } from 'pg';",
    'const prefetch = (db) => db.fetch(1);',
  ])
    assert.deepEqual(await saidOf(connections, FILE, text), [], text);
  for (const text of [
    "export const orderOf = () => fetch('https://example.com');",
    "globalThis.fetch('https://example.com');",
    "import pg from 'pg';",
    "import { request } from 'node:https';",
    "import { connect } from 'net';",
  ])
    says(
      await saidOf(connections, FILE, text),
      /^Ask through a client of src\/clients\/, of the context\.$/,
    );
});

test('a client ends each call in a given time', async () => {
  const path = 'src/clients/price-list/client.ts';
  const captures = { service: 'price-list' };
  const said = (call) =>
    saidOf(
      client,
      path,
      `export const priceList = () => ({ ask: method({ output: answerSchema, run: () => ${call} }) });\nimport { answerSchema } from './schema.ts';`,
      {
        captures,
      },
    );
  assert.deepEqual(await said('fetch(url, { signal })'), []);
  assert.deepEqual(
    await said(
      "fetch(url, { method: 'POST', signal: AbortSignal.timeout(5) })",
    ),
    [],
  );
  for (const call of ['fetch(url)', "fetch(url, { method: 'POST' })"])
    says(await said(call), /^Give it a signal, AbortSignal\.timeout/);
});

test("a client's members are methods whose output its schemas read, and its close", async () => {
  const path = 'src/clients/price-list/client.ts';
  const said = (made) =>
    saidOf(
      client,
      path,
      `import { answerSchema } from './schema.ts';\nimport { otherSchema } from 'a-package';\nexport const priceList = ${made};`,
      { captures: { service: 'price-list' } },
    );
  const ask = 'ask: method({ output: answerSchema.nullable(), run })';
  for (const made of [
    `() => ({ ${ask}, close })`,
    `({ url }): PriceList => { const run = () => 1; return { ${ask}, close: () => Promise.resolve() }; }`,
    `function () { return { ${ask} } satisfies PriceList; }`,
  ])
    assert.deepEqual(await said(made), [], made);
  for (const made of [
    '() => ({ ask: async () => 1, close })',
    '() => ({ ask, close })',
    '() => ({ async ask() {}, close })',
    '() => ({ ask: other({ output: answerSchema, run }) })',
    '() => made',
    '1',
  ])
    says(
      await said(made),
      /^A client is an object of its methods, each written as/,
    );
  for (const output of ['otherSchema', 'z.unknown()', 'made(answerSchema)'])
    says(
      await said(`() => ({ ask: method({ output: ${output}, run }) })`),
      /^Its output is read by a schema of its schema\.ts/,
    );
  says(
    await said('() => ({ ask: method({ run }) })'),
    /^Its output is read by a schema of its schema\.ts/,
  );
});

test('a type another file needs is in a types.ts, which has types alone', async () => {
  const path = 'src/shared/types.ts';
  for (const text of [
    "import type { z } from 'zod';\nexport type Order = z.infer<typeof orderSchema>;",
    'declare const brand: unique symbol;\nexport interface Order { [brand]: 1 }',
    "export type { Order } from './orders.ts';",
  ])
    assert.deepEqual(await saidOf(types, path, text), [], text);
  for (const text of [
    'export const order = 1;',
    "import { orderSchema } from './schema.ts';",
    "import './orders.ts';",
    "export { order } from './orders.ts';",
    'const order = 1;',
    'export enum Order { One }',
  ])
    says(await saidOf(types, path, text), /^A types\.ts has types alone/);
  for (const text of [
    'type Own = string;\nexport const order = 1;',
    "import type { Order } from './types.ts';",
  ])
    assert.deepEqual(await saidOf(types, FILE, text), [], text);
  for (const text of [
    'export type Order = string;',
    'export interface Order {}',
    "export type { Order } from './types.ts';",
    "export { type Order } from './types.ts';",
  ])
    says(
      await saidOf(types, FILE, text),
      /^Order is a type: export it from the types\.ts of its folder\.$/,
    );
  const generated = 'src/database/types.gen.ts';
  assert.deepEqual(
    await saidOf(types, generated, 'export interface DB {}'),
    [],
  );
});

test('a transaction uses nothing from outside of it', async () => {
  const path = 'src/routes/api/orders/POST/route.ts';
  const said = (handle) =>
    saidOf(
      transactions,
      path,
      `import { addOrder } from './queries.ts';\nexport const route = POST({ handle: ${handle} });`,
    );
  for (const handle of [
    'async ({ db }, { body }) => db.transaction().execute((tx) => addOrder(tx, body))',
    'async ({ db }) => db.transaction().execute(addOrder)',
    'async ({ db }) => db.transaction().execute((db) => addOrder(db))',
    'async (context, { body }) => context.db.transaction().execute((tx) => addOrder(tx, body))',
    'async ({ db }) => db.selectFrom("orders").execute()',
    // What was read before is a value, and after the transaction everything is there again.
    `async ({ db, log, reviews }, { body }) => {
      const rating = await reviews.ratingOf(body);
      const order = await db.transaction().execute(async (tx) => {
        const log = [rating];
        return addOrder(tx, log, body.db, { db: 1 });
      });
      log.info({}, 'Added.');
      return order;
    }`,
  ])
    assert.deepEqual(await said(handle), [], handle);
  for (const [name, handle] of [
    [
      'db',
      'async ({ db }, { body }) => db.transaction().execute(() => addOrder(db, body))',
    ],
    [
      'reviews',
      'async ({ db, reviews }) => db.transaction().execute(async (tx) => { await reviews.ratingOf(1); })',
    ],
    [
      'reviews',
      'async ({ db, reviews }) => db.transaction().execute((tx) => addOrder(tx, { reviews }))',
    ],
    [
      'log',
      'async ({ db, log }) => db.transaction().execute(async (tx) => { log.info({}); })',
    ],
    [
      'context',
      'async (context) => context.db.transaction().execute(async (tx) => context.reviews.ratingOf(1))',
    ],
    [
      'db',
      `async ({ db }) => db.transaction().setIsolationLevel('repeatable read')
        .setAccessMode('read only').execute(async (tx) => [await addOrder(tx), await addOrder(db)])`,
    ],
    [
      'db',
      'async ({ db }) => { const opening = db.transaction(); return opening.execute(() => addOrder(db)); }',
    ],
    // By another name.
    [
      'reviews',
      `async (context) => {
        const { db, reviews } = context;
        return db.transaction().execute(() => reviews.ratingOf(1));
      }`,
    ],
    [
      'other',
      'async ({ db }) => { const other = db; return db.transaction().execute(() => addOrder(other)); }',
    ],
    [
      'all',
      'async ({ db, reviews }) => { const all = { reviews }; return db.transaction().execute((tx) => addOrder(tx, all)); }',
    ],
    // By a function that uses it.
    [
      'add',
      `async ({ db }, { body }) => {
        const add = () => addOrder(db, body);
        return db.transaction().execute(async (tx) => add());
      }`,
    ],
    [
      'add',
      `async ({ db }) => {
        async function add() { await addOrder(db); }
        return db.transaction().execute(add);
      }`,
    ],
  ])
    says(
      await said(handle),
      new RegExp(
        `^${name} is not of the transaction: use what its callback is`,
      ),
    );
});
