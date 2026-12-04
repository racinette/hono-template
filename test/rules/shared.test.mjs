/** What is shared: one thing to a file, by its name, and two users for each. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as ofEndpoints from '../../espalier/src/shared/[...path]/used-twice.mjs';
import * as sharedFunction from '../../espalier/src/shared/functions/[function@camel].ts.mjs';
import * as method from '../../espalier/src/shared/methods/[method={GET,POST,PUT,PATCH,DELETE}].ts.mjs';
import * as sharedQuery from '../../espalier/src/shared/queries/[query@camel].ts.mjs';
import * as sharedSql from '../../espalier/src/shared/sql/[function@camel].ts.mjs';
import { saidOf, saidOfAll, says } from './rules.mjs';

test('a file exports one value, named as it is, and types', async () => {
  for (const [rule, folder, captures] of [
    [sharedFunction, 'shared/functions', { function: 'orderOf' }],
    [method, 'shared/methods', { method: 'orderOf' }],
    [sharedQuery, 'shared/queries', { query: 'orderOf' }],
    [sharedSql, 'shared/sql', { function: 'orderOf' }],
  ]) {
    const said = (text) =>
      saidOf(rule, `src/${folder}/orderOf.ts`, text, { captures });
    const own = 'export function orderOf() {}\nexport type Order = string;';
    assert.deepEqual(await said(own), []);
    says(
      await said(`${own}\nexport const MOST = 1;`),
      /^This file exports orderOf and types: MOST goes in a file of its own/,
    );
    assert.equal((await said('export default () => 1;')).length, 2);
  }
});

const used = (...paths) =>
  paths.map((path) => `import '#src/${path}';`).join('\n');

test('what endpoints share has two users, of which an endpoint is one', async () => {
  const query = 'src/shared/queries/orderOf.ts';
  const tree = {
    [query]: used('shared/functions/summaryOf.ts'),
    'src/shared/functions/summaryOf.ts': '',
    'src/shared/schemas/errors.ts': '',
    'src/shared/schemas/stored.ts': '',
    'src/routes/api/a/GET/route.ts': used('shared/queries/orderOf.ts'),
    'src/routes/api/a/GET/queries.ts': used('shared/queries/orderOf.ts'),
    'src/routes/api/a/POST/queries.ts': used('shared/queries/orderOf.ts'),
  };
  const shared = Object.keys(tree).filter((path) => path.includes('/shared/'));
  assert.deepEqual(await saidOfAll(ofEndpoints, tree, shared), []);
  tree['src/routes/api/a/POST/queries.ts'] = '';
  assert.deepEqual(
    (await saidOfAll(ofEndpoints, tree, shared)).sort(),
    ['functions/summaryOf.ts', 'queries/orderOf.ts'].map(
      (file) =>
        `src/shared/${file}: Only src/routes/api/a/GET uses it: it belongs there until something else does.`,
    ),
  );
  tree['src/app.ts'] = used('shared/functions/summaryOf.ts');
  says(await saidOfAll(ofEndpoints, tree, shared), /orderOf\.ts: Only/);
  says(
    await saidOfAll(ofEndpoints, { [query]: '' }, [query]),
    /orderOf\.ts: Nothing uses it: take it out\.$/,
  );
});
