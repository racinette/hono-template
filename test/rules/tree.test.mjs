/**
 * The project itself, in a copy with a few files of its own, where each rule is broken once: each is found
 * where it was broken, and nothing else is.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import {
  appendFile,
  cp,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  symlink,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { after, before, test } from 'node:test';
import { check } from 'espalier';

const here = path.resolve(import.meta.dirname, '../..');
/** Finds `node_modules` in the project or an enclosing monorepo workspace root. */
function nodeModulesOf(from) {
  for (let dir = from; ; dir = path.dirname(dir)) {
    const candidate = path.join(dir, 'node_modules');
    if (existsSync(candidate)) return candidate;
    if (path.dirname(dir) === dir)
      throw new Error(`node_modules not found above ${from}.`);
  }
}
const run = (...command) =>
  execFileSync(command[0], command.slice(1), { cwd: copy, stdio: 'pipe' });
const write = async (file, text) => {
  await mkdir(path.dirname(path.join(copy, file)), { recursive: true });
  await writeFile(path.join(copy, file), text);
};
let copy;

// The copy's own files, so that what is broken is there whatever the project has: endpoints, made as the
// guidance says, with one of each kind of shared file between them, and a migration.
const EXAMPLE = 'src/routes/api/rules-example';
const ENDPOINTS = [
  `${EXAMPLE}/GET`,
  `${EXAMPLE}/[thing]/PATCH`,
  `${EXAMPLE}/[thing]/DELETE`,
];
const testOf = (endpoint) =>
  `test/unit/${endpoint.slice('src/'.length)}/route.test.ts`;
const SHARED = ['functions', 'queries', 'schemas'].map(
  (kind) => `src/shared/${kind}/rulesExample.ts`,
);
const SQL = 'src/shared/sql/rulesExample.ts';
const CLIENT = 'src/clients/rules-example';
const numbered = (number) => String(number).padStart(5, '0');
const HAS_MIGRATIONS = existsSync(path.join(here, 'espalier/migrations'));
const migrations =
  HAS_MIGRATIONS && existsSync(path.join(here, 'migrations'))
    ? (await readdir(path.join(here, 'migrations'))).filter((name) =>
        name.endsWith('.sql'),
      )
    : [];
const MIGRATION = `migrations/${numbered(migrations.length + 1)}_rules_example.sql`;

const declaration = (endpoint) =>
  `espalier/${endpoint.replace(/\[\w+\]/g, "'$&'")}/ESPALIER.mjs`;
const declared = "export const instanceOf = '[segment]+';\n";

before(async () => {
  copy = await mkdtemp(path.join(tmpdir(), 'rules-'));
  for (const each of await readdir(here))
    if (!['.git', 'node_modules'].includes(each))
      await cp(path.join(here, each), path.join(copy, each), {
        recursive: true,
      });
  await symlink(nodeModulesOf(here), path.join(copy, 'node_modules'));
  for (const endpoint of ENDPOINTS)
    await write(declaration(endpoint), declared);
  for (const endpoint of ENDPOINTS) {
    run(
      'node_modules/.bin/espalier',
      'create',
      `${endpoint}/`,
      '--with',
      'queries.ts',
    );
    for (const shared of SHARED)
      await appendFile(
        path.join(copy, endpoint, 'route.ts'),
        `import '#${shared}';\n`,
      );
    run('node_modules/.bin/espalier', 'create', testOf(endpoint));
  }
  await write(
    `${ENDPOINTS[1]}/types.ts`,
    "import type { bodySchema } from './schema.js';\nexport type Body = typeof bodySchema;\n",
  );
  await appendFile(
    path.join(copy, ENDPOINTS[1], 'queries.ts'),
    "import type { Body } from './types.js';\n",
  );
  run('node_modules/.bin/espalier', 'create', `${CLIENT}/`);
  for (const shared of [...SHARED, SQL])
    await write(shared, 'export const rulesExample = 1;\n');
  if (HAS_MIGRATIONS)
    await write(
      MIGRATION,
      '-- +goose Up\nSELECT 1;\n\n-- +goose Down\nSELECT 1;\n',
    );
  // Nothing of the repository this is run in, as a hook of its would pass on.
  for (const name of Object.keys(process.env))
    if (name.startsWith('GIT_')) Reflect.deleteProperty(process.env, name);
  const user = ['-c', 'user.name=rules', '-c', 'user.email=rules@localhost'];
  run('git', 'init');
  run('git', 'add', '--all', '--', ':!node_modules');
  run('git', ...user, 'commit', '--no-gpg-sign', '--message', 'The project');
});
after(() => rm(copy, { recursive: true, force: true }));

const found = async () =>
  (await check({ cwd: copy, base: 'HEAD' }))
    .map((issue) => `${issue.code} ${issue.path}`)
    // In a project the library is frozen, so what breaks a rule in it is found a second time, as a change.
    .filter((found) => !found.startsWith('frozen_file_changed src/lib/'))
    .sort();

/** Ways to break a file: its text, or undefined where there was none, made into another or into none. */
const adding = (line) => (text) => `${text ?? ''}\n${line}\n`;
const importing = (from) => adding(`import '${from}';`);
const putting = (to, from) => (text) => {
  assert.ok(text.includes(from), `There is no ${from} to replace.`);
  return text.replace(from, to);
};
const gone = () => undefined;
const same = (text) => text;
const TEST =
  "import assert from 'node:assert/strict';\nimport { test } from 'node:test';\ntest('is one', () => { assert.ok(1); });\n";

const PRODUCTION_PORT = JSON.parse(
  readFileSync(path.join(here, 'configs/production.json'), 'utf8'),
).http.port;
const OTHER_PORT = PRODUCTION_PORT === 80 ? 81 : 80;
/** Replaces the `db` service's image tag with an unversioned tag, whatever image or engine the project uses. */
const untaggedDb = (text) => {
  const lines = text.split('\n');
  const at = lines.findIndex((line) => /^\s+db:\s*$/.test(line));
  assert.ok(at !== -1, 'There is no service db in compose.yaml.');
  const depth = lines[at].search(/\S/);
  for (let i = at + 1; i < lines.length; i += 1) {
    const line = lines[i];
    if (line.trim() === '' || line.trim().startsWith('#')) continue;
    if (line.search(/\S/) <= depth) break;
    if (/^\s+image:\s*/.test(line)) {
      lines[i] = line.replace(/^(\s+image:\s*).+$/, '$1postgres:latest');
      return lines.join('\n');
    }
  }
  assert.fail('There is no db image to replace.');
};

const [LIST, CHANGE, REMOVE] = ENDPOINTS;
const [FUNCTION, QUERY, SCHEMA] = SHARED;
const route = () => 'export const route = GET({});';
/** The code of what is found, the file broken and how, and where it is found if not in the file. */
const BROKEN = [
  // An endpoint.
  ['unexpected_path', `${LIST}/cache.ts`, adding('')],
  ['one-export', `${LIST}/route.ts`, adding('export const a = 1;')],
  ['import', `${LIST}/queries.ts`, importing('hono')],
  ['throw', `${LIST}/queries.ts`, adding('throw new Error();')],
  ['coerce', `${LIST}/schema.ts`, adding('const limit = z.coerce.number();')],
  ['object-kind', `${LIST}/schema.ts`, adding('const e = itemSchema.strip();')],
  [
    'refined',
    `${LIST}/schema.ts`,
    adding('const f = itemSchema.refine(isOne).partial();'),
  ],
  [
    'one-way',
    `${LIST}/schema.ts`,
    adding('const g = z.string().transform(isOne);'),
  ],
  ['schema-form', `${LIST}/schema.ts`, putting('', ' satisfies JsonSchema')],
  ['endpoint', `${CHANGE}/route.ts`, putting('made({', 'PATCH({')],
  [
    'own-schema',
    `${LIST}/route.ts`,
    putting('query: answerSchema,\n  answers:', 'answers:'),
  ],
  ['import', `${CHANGE}/route.ts`, importing(`#${LIST}/queries.ts`)],
  ['import', `${CHANGE}/schema.ts`, importing('kysely')],
  [
    'schema-name',
    `${CHANGE}/schema.ts`,
    adding('export const kind = z.string() satisfies JsonSchema;'),
  ],
  [
    'endpoint-schema',
    `${CHANGE}/schema.ts`,
    adding(
      "export const sentSchema = errorNamed('thingSent', 'It is sent.') satisfies JsonSchema;",
    ),
  ],
  [
    'counterpart',
    'src/shared/schemas/stored.wire.ts',
    adding('export const extraSchema = z.string() satisfies JsonSchema;'),
  ],
  [
    'schema-inside',
    `${LIST}/schema.ts`,
    adding("const a = z.array(z.object({}).describe('A.'));"),
  ],
  [
    'schema-description',
    `${LIST}/schema.ts`,
    adding('const b = z.object({});'),
  ],
  [
    'field-description',
    `${LIST}/schema.ts`,
    adding('const c = { d: z.string() };'),
  ],
  ['params-name', `${CHANGE}/schema.ts`, putting('other:', 'thing:')],
  ['strict', `${CHANGE}/schema.ts`, putting('.object(', '.strictObject(')],
  ['endpoint-type', `${CHANGE}/types.ts`, adding('export type Change = Body;')],
  ['type-use', `${CHANGE}/types.ts`, adding('')],
  ['import', `${CHANGE}/types.ts`, adding("import type * as a from 'pg';")],
  ['missing_required_file', `${REMOVE}/schema.ts`, gone],
  ['undeclared_instance', `${EXAMPLE}/PUT/route.ts`, route, `${EXAMPLE}/PUT/`],
  [undefined, `${EXAMPLE}/PUT/schema.ts`, adding('')],
  [undefined, `${EXAMPLE}/PUT/queries.ts`, adding('')],
  ['url-name', `${EXAMPLE}/badName/GET/route.ts`, route],
  [undefined, `${EXAMPLE}/badName/GET/schema.ts`, adding('')],
  [undefined, `${EXAMPLE}/badName/GET/queries.ts`, adding('')],
  [undefined, declaration(`${EXAMPLE}/badName/GET`), () => declared],
  // An endpoint in its path's own folder, beside its methods.
  [
    'method',
    `${EXAMPLE}/[thing]/route.ts`,
    () =>
      "import { paramsSchema } from './schema.js';\nexport const route = GET({ params: paramsSchema });",
  ],
  [
    undefined,
    `${EXAMPLE}/[thing]/schema.ts`,
    adding(
      "export const paramsSchema = z.object({ thing: z.string().describe('It.') }).describe('One.') satisfies UrlSchema;",
    ),
  ],
  [undefined, `${EXAMPLE}/[thing]/queries.ts`, adding('')],
  [undefined, declaration(`${EXAMPLE}/[thing]`), () => declared],
  // What is shared.
  ['one-export', FUNCTION, adding('export const a = 1;')],
  ['import', FUNCTION, importing('#src/app.js')],
  ['import', QUERY, importing('hono')],
  ['import', SCHEMA, importing('node:zlib')],
  ['import', SQL, importing('#src/lib/database/connect.js')],
  ['import', 'src/methods.ts', importing('#src/app.js')],
  // A client.
  ['import', `${CLIENT}/client.ts`, importing('#src/app.js')],
  ['timeout', `${CLIENT}/client.ts`, putting('', ', { signal }')],
  [
    'client-method',
    `${CLIENT}/client.ts`,
    putting('output: z.unknown(),', 'output: answerSchema,'),
  ],
  ['one-export', `${CLIENT}/client.ts`, adding('export const a = 1;')],
  ['import', `${CLIENT}/schema.ts`, importing('pg')],
  [
    'import',
    `${CLIENT}/types.ts`,
    adding("import type * as a from '#src/types.js';"),
  ],
  [
    'missing_required_file',
    'src/clients/rules-half/client.ts',
    () => 'export const rulesHalf = () => ({});',
    'src/clients/rules-half/schema.ts',
  ],
  [
    'missing_required_file',
    'src/clients/rules-half/client.ts',
    adding(''),
    'src/clients/rules-half/types.ts',
  ],
  [
    'import',
    'src/shared/schemas/stored.ts',
    importing('#src/lib/database/connect.js'),
  ],
  [
    'shared-use',
    'src/shared/functions/unused.ts',
    adding('export const unused = 1;'),
  ],
  // The library, the database, the API and the programs.
  ['import', 'src/lib/http/reply.ts', importing(`#${FUNCTION}`)],
  ['unexpected_path', 'src/lib/http/cache/store.ts', adding('')],
  [
    'import',
    'src/lib/database/connect.ts',
    importing('#src/database/domains.js'),
  ],
  ['import', 'src/database/domains.ts', importing('#src/lib/http/reply.js')],
  ['import', 'src/app.ts', importing('#src/lib/database/connect.js')],
  ['program', 'src/bin/serve.ts', adding('export const a = 1;')],
  // Every file.
  [
    'in-transaction',
    `${LIST}/route.ts`,
    adding('const all = ({ db }) => db.transaction().execute(() => TODO(db));'),
  ],
  ['type-place', 'src/lib/http/reply.ts', adding('export type A = 1;')],
  ['types-alone', 'src/lib/http/types.ts', adding('export const a = 1;')],
  ['connection', 'src/lib/http/canonical.ts', adding("fetch('/');")],
  [
    'import',
    'src/types.ts',
    adding("import type * as a from './http/types.js';"),
  ],
  ['environment', 'src/lib/database/connect.ts', adding('process.env.URL;')],
  ['environment', 'src/bin/serve.ts', adding('process.env.URL;')],
  ['log', 'src/lib/database/connect.ts', importing('pino')],
  [
    'sql',
    'src/lib/database/connect.ts',
    adding("import { sql } from 'kysely';"),
  ],
  ['import-path', 'src/lib/http/server.ts', importing('../http/reply.js')],
  ['name', 'src/shared/sql/helpers.ts', adding('export const helpers = 1;')],
  // Around src/.
  ...(HAS_MIGRATIONS
    ? [
        [
          'migration-number',
          'migrations/99999_late.sql',
          () => '-- +goose Up\nSELECT 1;\n\n-- +goose Down\nSELECT 1;\n',
        ],
        [
          'migration-ways',
          MIGRATION,
          putting('SELECT 1;\n', '-- +goose Down\nSELECT 1;\n'),
        ],
      ]
    : []),
  ['image-base', 'docker/Dockerfile', putting(':24-alpine', ':24.23.0-alpine')],
  ['image-user', 'docker/Dockerfile', putting('USER root', 'USER node')],
  ['image-packages', 'docker/Dockerfile', putting('', ' --omit=dev')],
  ['image-program', 'docker/Dockerfile', putting('other.js"]', 'serve.js"]')],
  [
    'image-port',
    'docker/Dockerfile',
    putting(`EXPOSE ${OTHER_PORT}`, `EXPOSE ${PRODUCTION_PORT}`),
  ],
  ['image-context', 'docker/Dockerfile.dockerignore', putting('', '*\n')],
  ['postgres-version', 'compose.yaml', untaggedDb],
  ...(HAS_MIGRATIONS
    ? [['frozen_file_changed', MIGRATION, adding('SELECT 1;')]]
    : []),
  // The tests.
  ['untested-schema', `${LIST}/schema.ts`, same],
  ['untested-endpoint', `${EXAMPLE}/PUT/route.ts`, same],
  ['untested-endpoint', `${EXAMPLE}/badName/GET/route.ts`, same],
  ['untested-endpoint', `${EXAMPLE}/[thing]/route.ts`, same],
  [
    'endpoint-title',
    testOf(LIST),
    putting("describe('the list'", "describe('GET /api/rules-example'"),
  ],
  [
    'answer-untested',
    testOf(CHANGE),
    putting("test('so'", "test('200: TODO what is answered, and of what'"),
  ],
  [
    'answer-undeclared',
    testOf(REMOVE),
    adding("test('404: so', () => { assert.equal(1, 404); });"),
  ],
  [
    'other-endpoint',
    testOf(REMOVE),
    importing(`${'../'.repeat(7)}${LIST}/route.ts`),
  ],
  [
    'needs-service',
    'test/unit/app.test.ts',
    importing('../support/database.js'),
  ],
  // What pglite.ts gives by the project's choice, no test asks for by itself.
  [
    'needs-service',
    'test/unit/app.test.ts',
    importing('../support/onServer.js'),
  ],
  ['mirror', 'test/unit/orders.test.ts', () => TEST],
  ['mirror', 'test/integration/clients/rules-other.test.ts', () => TEST],
  ['mirror', 'test/scripts/rules-other.test.ts', () => TEST],
  ['no-test', 'test/integration/nothing.test.ts', adding('')],
  [
    'asserts-nothing',
    'test/integration/idle.test.ts',
    () => "test('is idle', () => {});",
  ],
  [
    'left-out',
    'test/integration/some.test.ts',
    () => "test.only('is one', () => { assert.ok(1); });",
  ],
  [
    'support-asserts',
    'test/support/context.ts',
    importing('node:assert/strict'),
  ],
  [
    'support-tests',
    'test/support/things.ts',
    adding("import { test } from 'node:test';"),
  ],
  ['unverified', 'package.json', putting('', 'npm run guidance:check && ')],
  [
    'check-of',
    'package.json',
    putting(
      '"routes:check": "tsx scripts/routes.ts"',
      '"routes:check": "tsx scripts/routes.ts --check"',
    ),
  ],
  [
    'unchecked',
    'package.json',
    (text) =>
      putting(
        'npm run check && npm run lint:code && ',
        'npm run check && ',
      )(putting('', ' && npm run lint:code')(text)),
  ],
  [
    'other-lint',
    'package.json',
    putting('"lint": "espalier lint"', '"lint": "tsx scripts/lint.ts"'),
  ],
  ['exact-version', 'package.json', putting('"espalier": "^', '"espalier": "')],
  ['env', 'envs/serve.env.example', adding('HTTP_PORT=8797')],
  [
    'env-program',
    'src/envs/report.ts',
    () =>
      "import { z } from 'zod';\nexport const reportEnvSchema = z.object({});",
  ],
  ['env', 'src/envs/report.ts', (text) => text],
  ['env-program', 'src/bin/serve.ts', importing('#src/envs/other.js')],
  ['config', 'configs/test.json', putting('"port": "0"', '"port": 0')],
  ['unexpected_path', 'configs/notes.md', adding('')],
  [
    'undeclared_instance',
    'configs/staging.json',
    () => readFileSync(path.join(here, 'configs/local.json'), 'utf8'),
  ],
  ['unexpected_path', 'src/notes.md', adding('')],
];

test('the project as it is breaks no rule, with endpoints as they are created', async () => {
  assert.deepEqual(await found(), []);
});

test('each rule, broken once, is found where it was broken', async () => {
  for (const [, file, broken] of BROKEN) {
    const there = path.join(copy, file);
    const text = existsSync(there) ? await readFile(there, 'utf8') : undefined;
    const other = broken(text);
    if (other === undefined) await rm(there);
    else await write(file, other);
  }
  const expected = BROKEN.flatMap(([code, file, , found = file]) =>
    code ? `${code} ${found}` : [],
  );
  assert.deepEqual(await found(), expected.sort());
});
