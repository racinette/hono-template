/** The tests: what a test file is, where a unit test belongs and what it reaches, and what must have one. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as tested from '../../espalier/[...path]/tested.mjs';
import * as runs from '../../espalier/test/[...path]/runs.mjs';
import * as client from '../../espalier/test/integration/clients/[service@kebab].test.ts.mjs';
import * as script from '../../espalier/test/scripts/[script@kebab].test.ts.mjs';
import * as support from '../../espalier/test/support/[part@camel].ts.mjs';
import * as unit from '../../espalier/test/unit/[level](0..)/[module].test.ts.mjs';
import { saidOf, saidOfAll, says } from './rules.mjs';

const HEAD =
  "import assert from 'node:assert/strict';\nimport { test } from 'node:test';\n";

test('a test file has tests, each of which asserts, and leaves none out', async () => {
  const said = (text) => saidOf(runs, 'test/unit/a.test.ts', HEAD + text);
  for (const text of [
    "test('is one', () => { assert.equal(1, 1); });",
    "const same = (a, b) => { assert.equal(a, b); };\ntest('is one', () => { same(1, 1); });",
    "const check = () => { const { passes } = made(); passes(); };\nfunction made() { const passes = () => assert.ok(true); return { passes }; }\ntest('is one', check);\ntest('is two', () => { check(); });",
    "test('does not compile', () => {\n  // @ts-expect-error -- A GET has no body.\n  GET({ body });\n});",
    "describe('one', () => { it('is one', async (t) => { await t.test('inside', () => { assert.ok(1); }); }); });",
  ])
    assert.deepEqual(await said(text), [], text);
  says(await said(''), /^This file has no test: write one/);
  says(
    await said("test('is one', () => { one(); });"),
    /^"is one" asserts nothing: a test compares/,
  );
  says(
    await said(
      "const same = () => {};\ntest('is one', () => { same(1, 1); });",
    ),
    /^"is one" asserts nothing/,
  );
  for (const [text, how] of [
    ["test.only('is one', () => { assert.ok(1); });", '.only()'],
    ["test.skip('is one', () => { assert.ok(1); });", '.skip()'],
    [
      "describe.todo('one', () => { test('is one', () => { assert.ok(1); }); });",
      '.todo()',
    ],
    ["test('is one', (t) => { t.skip(); assert.ok(1); });", '.skip()'],
    ["test('is one', { skip: true }, () => { assert.ok(1); });", 'skip'],
    [
      "describe('one', { only: true }, () => { test('is one', () => { assert.ok(1); }); });",
      'only',
    ],
  ])
    says(
      await said(text),
      new RegExp(`^${how.replace(/[.()]/g, '\\$&')} leaves tests out of a run`),
    );
});

test('a unit test is of the file of src/ at its path', async () => {
  const text = `${HEAD}test('is one', () => { assert.ok(1); });`;
  const said = (path, captures) =>
    saidOf(unit, path, text, { captures, 'src/shared/functions/total.ts': '' });
  assert.deepEqual(
    await said('test/unit/shared/functions/total.test.ts', {
      level: ['shared', 'functions'],
      module: 'total',
    }),
    [],
  );
  says(
    await said('test/unit/shared/functions/sum.test.ts', {
      level: ['shared', 'functions'],
      module: 'sum',
    }),
    /^There is no src\/shared\/functions\/sum\.ts: a unit test is of the file of src\/ at its own path/,
  );
  says(
    await said('test/unit/orders.test.ts', { level: [], module: 'orders' }),
    /^There is no src\/orders\.ts/,
  );
});

test('a unit test reaches no service, by itself or by what it stands on', async () => {
  const path = 'test/unit/shared/functions/total.test.ts';
  const said = (imports, others = {}) =>
    saidOf(unit, path, `${imports}\n${HEAD}`, {
      captures: { level: ['shared', 'functions'], module: 'total' },
      'src/shared/functions/total.ts': '',
      ...others,
    });
  const support = {
    'test/support/context.ts': "import { emptyDatabase } from './pglite.js';",
    'test/support/pglite.ts': "import { PGlite } from '@electric-sql/pglite';",
    'test/support/api.ts': "import { testDatabase } from './database.js';",
    'test/support/database.ts': "import pg from 'pg';",
  };
  for (const imports of [
    "import { total } from '../../../../src/shared/functions/total.js';",
    "import type { Prices } from '../../../../src/clients/prices/types.js';",
    "import type { connect } from '../../../../src/lib/database/connect.js';",
    "import { context } from '../../../support/context.js';",
    "import { readFileSync } from 'node:fs';\nimport { z } from 'zod';",
  ])
    assert.deepEqual(await said(imports, support), [], imports);
  for (const [imports, what] of [
    ["import pg from 'pg';", /^pg is of a service, and a unit test needs none/],
    ["import { createServer } from 'node:http';", /^node:http is of a service/],
    [
      "import { spawn } from 'node:child_process';",
      /^node:child_process is of/,
    ],
    [
      "import { prices } from '../../../../src/clients/prices/client.js';",
      /^src\/clients\/prices\/client\.ts is of a service/,
    ],
    [
      "import { connect } from '../../../../src/lib/database/connect.js';",
      /^src\/lib\/database\/connect\.ts is of a service/,
    ],
    [
      "import { dependenciesOf } from '../../../../src/bin/shared/dependencies.js';",
      /^src\/bin\/shared\/dependencies\.ts is of a service/,
    ],
    [
      "import { apiDatabase } from '../../../support/api.js';",
      /^test\/support\/api\.ts reaches pg, which is of a service.*or put this in test\/integration\/\.$/,
    ],
  ])
    says(await said(imports, support), what);
});

const ROUTE = (answers) =>
  `export const route = GET({ summary: '', params: paramsSchema, answers: ${answers}, handle });`;

test("an endpoint's test is named as it is asked, asserts each status it declares, and is of its own endpoint", async () => {
  const folder = 'routes/api/orders/[order]/GET';
  const said = (
    text,
    answers = '{ 200: answerSchema, 404: noSuchOrderSchema }',
  ) =>
    saidOf(unit, `test/unit/${folder}/route.test.ts`, HEAD + text, {
      captures: { level: folder.split('/'), module: 'route' },
      [`src/${folder}/route.ts`]: ROUTE(answers),
    });
  const one = (status, title = `${status}: so`) =>
    `test('${title}', async () => { const answer = await route.handle(); assert.equal(answer.status, ${status}); });`;
  const grouped = (...tests) =>
    `describe('GET /api/orders/{order}', () => {\n${tests.join('\n')}\n});`;
  assert.deepEqual(
    await said(grouped(one(200), one(404), one(200, 'and'))),
    [],
  );
  assert.deepEqual(
    await said(
      grouped(
        "test('200: so', async () => { assert.deepEqual([answer.status, answer.body], [200, {}]); });",
        one(404),
      ),
    ),
    [],
  );
  // What its answers are is not read where they are no list of statuses.
  assert.deepEqual(await said(grouped(one(200)), 'declared'), []);
  says(
    await said(`describe('an order', () => {\n${one(200)}\n${one(404)}\n});`),
    /^Its tests are in a group named as the endpoint is asked: describe\('GET \/api\/orders\/\{order\}', \.\.\.\)\.$/,
  );
  says(
    await said(grouped(one(200))),
    /^src\/routes\/api\/orders\/\[order\]\/GET\/route\.ts answers 404, and no test here is named '404: \.\.\.' and asserts that status\.$/,
  );
  // Named for it, and asserting another; asserting it, and not named for it.
  says(
    await said(
      grouped(
        one(200),
        "test('404: so', async () => { assert.equal(answer.status, 200); });",
      ),
    ),
    /answers 404, and no test here/,
  );
  says(await said(grouped(one(200), one(404, 'no order'))), /answers 404/);
  says(
    await said(grouped(one(200), one(404), one(409))),
    /^src\/routes\/api\/orders\/\[order\]\/GET\/route\.ts declares no 409: its answers are 200, 404\.$/,
  );
  says(
    await said(
      `import { route as other } from '../../../../../../../src/routes/api/orders/POST/route.js';\nimport { answerSchema } from '../../../../../../../src/routes/api/orders/[order]/GET/schema.js';\n${grouped(one(200), one(404))}`,
    ),
    /^src\/routes\/api\/orders\/POST\/route\.ts is another endpoint's: a test is of its own/,
  );
});

test('every endpoint has a test, and every schema with code of its own', async () => {
  const route = 'src/routes/api/orders/GET/route.ts';
  const schema = 'src/routes/api/orders/GET/schema.ts';
  const stored = 'src/shared/schemas/stored.ts';
  const tree = {
    [route]: ROUTE('{ 200: answerSchema }'),
    [schema]: 'export const answerSchema = z.object({}) satisfies JsonSchema;',
    [stored]: 'export const errorSchema = z.object({}) satisfies JsonSchema;',
    'test/unit/routes/api/orders/GET/route.test.ts': '',
  };
  const said = (change = {}, without = []) => {
    const changed = Object.fromEntries(
      Object.entries({ ...tree, ...change }).filter(
        ([path]) => !without.includes(path),
      ),
    );
    return saidOfAll(tested, changed);
  };
  assert.deepEqual(await said(), []);
  says(
    await said({}, ['test/unit/routes/api/orders/GET/route.test.ts']),
    /^src\/routes\/api\/orders\/GET\/route\.ts: This endpoint has no test: npx espalier create 'test\/unit\/routes\/api\/orders\/GET\/route\.test\.ts'/,
  );
  for (const code of [
    'z.codec(z.string(), z.date(), { decode, encode })',
    'z.strictObject(facts).partial().refine(isOne)',
    'z.string().superRefine(isOne)',
    'z.string().check(isOne)',
  ]) {
    const text = `export const answerSchema = ${code} satisfies JsonSchema;`;
    says(
      await said({ [schema]: text }),
      /^src\/routes\/api\/orders\/GET\/schema\.ts: This schema has a codec or a check of its own, and no test: npx espalier create 'test\/unit\/routes\/api\/orders\/GET\/schema\.test\.ts'\.$/,
    );
    says(
      await said({ [stored]: text }),
      /^src\/shared\/schemas\/stored\.ts: This schema/,
    );
    assert.deepEqual(
      await said({
        [schema]: text,
        'test/unit/routes/api/orders/GET/schema.test.ts': '',
      }),
      [],
    );
  }
});

test('a test of a client or of a script is of one there is', async () => {
  const text = `${HEAD}test('is one', () => { assert.ok(1); });`;
  const ofClient = (service) =>
    saidOf(client, `test/integration/clients/${service}.test.ts`, text, {
      captures: { service },
      'src/clients/prices/client.ts': '',
    });
  assert.deepEqual(await ofClient('prices'), []);
  says(await ofClient('rates'), /^There is no src\/clients\/rates\/client\.ts/);
  const ofScript = (name) =>
    saidOf(script, `test/scripts/${name}.test.ts`, text, {
      captures: { script: name },
      'scripts/routes.ts': '',
    });
  assert.deepEqual(await ofScript('routes'), []);
  says(await ofScript('words'), /^There is no scripts\/words\.ts/);
});

test('what tests stand on declares no test and asserts nothing', async () => {
  const said = (text) => saidOf(support, 'test/support/orders.ts', text);
  for (const text of [
    "import { after } from 'node:test';\nimport type { TestContext } from 'node:test';",
    "import { sql } from 'kysely';",
  ])
    assert.deepEqual(await said(text), [], text);
  says(
    await said("import assert from 'node:assert/strict';"),
    /^What is asserted is the test’s: give back what was made or read/,
  );
  says(
    await said("import { after, test } from 'node:test';"),
    /^A test is declared in a test file/,
  );
});
