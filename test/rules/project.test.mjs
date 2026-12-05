/** The files around src/: the migrations' numbers, the commands, and where a test belongs. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import * as migration from '../../espalier/migrations/[number=0000]_[subject@snake].sql.mjs';
import * as example from '../../espalier/.env.example.mjs';
import * as config from '../../espalier/configs/[environment@kebab].json.mjs';
import * as commands from '../../espalier/package.json.mjs';
import * as unit from '../../espalier/test/unit/[subject@kebab].test.ts.mjs';
import { saidOf, saidOfGroup, says } from './rules.mjs';

test('the migrations are numbered from 0001, with none left out and none twice', async () => {
  const numbered = (...numbers) =>
    saidOfGroup(
      migration,
      'order',
      numbers.map((number, place) => ({
        path: `migrations/${number}_step_${place}.sql`,
        captures: { number },
      })),
    );
  assert.deepEqual(await numbered('0001', '0002', '0003'), []);
  says(
    await numbered('0001', '0003'),
    /0003_step_1\.sql: This is the migration after 1 others: its number is 0002\.$/,
  );
  says(await numbered('0001', '0001'), /its number is 0002\.$/);
  says(await numbered('0002'), /its number is 0001\.$/);
  assert.equal(migration.frozen, true);
});

test('verify runs every check and test, what needs no database through check, and every version is exact', async () => {
  const own = await readFile('package.json', 'utf8');
  const said = (change) => {
    const changed = JSON.parse(own);
    change(changed);
    return saidOf(commands, 'package.json', JSON.stringify(changed));
  };
  const without = (script, name) =>
    script
      .split(' && ')
      .filter((each) => each !== `npm run ${name}`)
      .join(' && ');
  assert.deepEqual(await said(() => {}), []);
  for (const name of [
    'lint',
    'lint:code',
    'typecheck',
    'routes:check',
    'guidance:check',
    'fmt:check',
    'test',
    'test:rules',
  ]) {
    says(
      await said(({ scripts }) => {
        scripts.check = without(scripts.check, name);
      }),
      new RegExp(`^verify does not run ${name}\\.$`),
    );
    says(
      await said(({ scripts }) => {
        scripts.check = without(scripts.check, name);
        scripts.verify += ` && npm run ${name}`;
      }),
      new RegExp(
        `^check does not run ${name}, so a commit that breaks it goes`,
      ),
    );
  }
  for (const name of ['db:types:check', 'test:db', 'test:api'])
    says(
      await said(({ scripts }) => {
        scripts.verify = without(scripts.verify, name);
      }),
      new RegExp(`^verify does not run ${name}\\.$`),
    );
  says(
    await said(({ scripts }) => {
      scripts['words:check'] = 'node scripts/words.ts --check';
    }),
    /^verify does not run words:check\.$/,
  );
  says(
    await said(({ dependencies }) => {
      dependencies.zod = '^4.0.0';
    }),
    /^The version of zod is exact: npm install --save-exact\.$/,
  );
  says(
    await said(({ devDependencies }) => {
      devDependencies.espalier = '~0.12.0';
    }),
    /^The version of espalier is exact/,
  );
  says(
    await said(({ scripts }) => {
      scripts.lint = 'espalier lint';
    }),
    /^lint is node scripts\/lint\.ts, which finds/,
  );
});

test('a unit test needs no database', async () => {
  const path = 'test/unit/orders.test.ts';
  const from = (file) => `import { it } from '../support/${file}.ts';`;
  assert.deepEqual(await saidOf(unit, path, from('proxy')), []);
  for (const file of ['database', 'api'])
    says(
      await saidOf(unit, path, from(file)),
      /^A unit test needs no database: put this one in test\/db\/\.$/,
    );
});

test("an environment's settings are those the schema says, each as it says", async () => {
  const local = JSON.parse(await readFile('configs/local.json', 'utf8'));
  const said = (settings) =>
    saidOf(config, 'configs/staging.json', JSON.stringify(settings));
  assert.deepEqual(await said(local), []);
  says(
    await said({ ...local, http: { ...local.http, port: '8797' } }),
    /^http\.port: .*expected number.* src\/config\.ts says what a setting is\.$/,
  );
  says(
    await said({ ...local, logLevl: 'info' }),
    /^The file: Unrecognized key/,
  );
  says(await said({ ...local, database: undefined }), /^database: /);
  says(await saidOf(config, 'configs/staging.json', '{'), /^It is not JSON\.$/);
});

test('the example of the environment is read by every schema of it, and has nothing they do not know', async () => {
  const own = await readFile('.env.example', 'utf8');
  const said = (text) =>
    saidOf(example, '.env.example', text, {
      'src/envs/migrate.ts': '',
      'src/envs/serve.ts': '',
    });
  assert.deepEqual(await said(own), []);
  says(
    await said(own.replace(/^OWNER_DATABASE_URL=.*\n/m, '')),
    /^OWNER_DATABASE_URL: .* The schema of src\/envs\/migrate\.ts reads it\.$/,
  );
  says(
    await said(
      own.replace(/^READER_DATABASE_URL=.*$/m, 'READER_DATABASE_URL=there'),
    ),
    /^READER_DATABASE_URL: .* The schema of src\/envs\/serve\.ts reads it\.$/,
  );
  says(
    await said(`${own}HTTP_PORT=8797\n`),
    /^HTTP_PORT is read by no schema of src\/envs\//,
  );
  says(
    await saidOf(example, '.env.example', own, { 'src/envs/report.ts': '' }),
    /^src\/envs\/report\.ts is not read here: add its schema to SCHEMAS/,
  );
});
