/** The files around src/: the migrations' numbers, the commands, and the settings. */
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import * as example from '../../espalier/envs/[program@kebab].env.example.mjs';
import * as config from '../../espalier/configs/[environment@kebab].json.mjs';
import * as commands from '../../espalier/package.json.mjs';
import * as compose from '../../espalier/compose.yaml.mjs';
import * as image from '../../espalier/docker/Dockerfile.mjs';
import * as context from '../../espalier/docker/Dockerfile.dockerignore.mjs';
import * as node from '../../espalier/.nvmrc.mjs';
import * as workflow from '../../espalier/.github/workflows/verify.yml.mjs';
import * as commit from '../../espalier/.githooks/pre-commit.mjs';
import * as build from '../../espalier/tsconfig.build.json.mjs';
import * as updates from '../../espalier/.github/dependabot.yml.mjs';
import * as through from '../../espalier/src/middlewares/[middleware@camel].ts.mjs';
import * as tested from '../../espalier/[...path]/tested.mjs';
import * as together from '../../espalier/test/integration/[subject@kebab].test.ts.mjs';
import { saidOf, saidOfAll, saidOfGroup, says } from './rules.mjs';

const MIGRATION_RULE =
  'espalier/migrations/[number=00000]_[subject@snake].sql.mjs';
if (existsSync(MIGRATION_RULE)) {
  const migration = await import(`../../${MIGRATION_RULE}`);
  test('the migrations are numbered from 00001, with none left out and none twice', async () => {
    const numbered = (...numbers) =>
      saidOfGroup(
        migration,
        'order',
        numbers.map((number, place) => ({
          path: `migrations/${number}_step_${place}.sql`,
          captures: { number },
        })),
      );
    assert.deepEqual(await numbered('00001', '00002', '00003'), []);
    says(
      await numbered('00001', '00003'),
      /00003_step_1\.sql: This is the migration after 1 others: its number is 00002\.$/,
    );
    says(await numbered('00001', '00001'), /its number is 00002\.$/);
    says(await numbered('00002'), /its number is 00001\.$/);
    assert.equal(migration.frozen, true);
  });
}

/** The scripts that generate, each as it writes. */
const SCRIPTS = Object.fromEntries(
  ['routes', 'openapi', 'db-types'].map((name) => [
    `scripts/${name}.ts`,
    "import { generated } from './generated.js';",
  ]),
);

test('verify runs every check and test, what needs no database through check, and every version is exact', async () => {
  const own = await readFile('package.json', 'utf8');
  const parsed = JSON.parse(own);
  const said = (change) => {
    const changed = JSON.parse(own);
    change(changed);
    return saidOf(commands, 'package.json', JSON.stringify(changed), SCRIPTS);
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
    'openapi:check',
    ...('db:types:check' in parsed.scripts ? ['db:types:check'] : []),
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
  for (const name of ['test:integration'])
    says(
      await said(({ scripts }) => {
        scripts.verify = without(scripts.verify, name);
      }),
      new RegExp(`^verify does not run ${name}\\.$`),
    );
  says(
    await said(({ scripts }) => {
      scripts.words = 'node scripts/words.ts';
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
      scripts['routes:check'] = 'tsx scripts/routes.ts';
    }),
    /^routes:check is what routes runs, with --check.*"tsx scripts\/routes\.ts --check"\.$/,
  );
  says(
    await said(({ scripts }) => {
      scripts.lint = 'espalier lint';
    }),
    /^lint is tsx scripts\/lint\.ts, which finds/,
  );
  // Conditional #src/* imports (e.g. a monorepo source condition) are allowed when default targets dist/.
  assert.deepEqual(
    await said((pkg) => {
      pkg.imports = {
        '#src/*': { source: './src/*', default: './dist/*' },
      };
    }),
    [],
  );
  assert.deepEqual(
    await said((pkg) => {
      pkg.imports = {
        '#src/*.js': { source: './src/*.ts', default: './dist/*.js' },
      };
    }),
    [],
  );
  for (const imports of [
    { '#src/*': './src/*' },
    { '#src/*': { source: './src/*' } },
    undefined,
  ])
    says(
      await said((pkg) => {
        pkg.imports = imports;
      }),
      /^What is built imports by #src\/ what is built/,
    );
});

test('the database is the PostgreSQL the unit tests run on, by the version of PGlite', async () => {
  const said = (image, pglite, parser, engine) =>
    saidOf(
      compose,
      'compose.yaml',
      `services:\n  cache:\n    image: redis:8.12.1-alpine\n  db:\n    # The database.\n    image: ${image}\n    ports: []\n`,
      {
        'package.json': JSON.stringify({
          devDependencies: {
            '@electric-sql/pglite': pglite,
            ...(parser && { 'pgsql-parser': parser }),
          },
        }),
        ...(engine && {
          'database.config.ts': `export default {\n  migrations: [],\n  engine: '${engine}',\n};\n`,
        }),
      },
    );
  // And the parser that reads the migrations' statements is of its version too.
  assert.deepEqual(await said('postgres:18.7-alpine', '0.5.17', '18.4.9'), []);
  says(
    await said('postgres:18.7-alpine', '0.5.17', '17.6.2'),
    /^This is PostgreSQL 18, and pgsql-parser 17\.6\.2 reads SQL as PostgreSQL 17 does/,
  );
  assert.deepEqual(await said('postgres:18.7-alpine', '0.5.17'), []);
  assert.deepEqual(await said('postgres:18.6', '0.5.16'), []);
  says(
    await said('postgres:18.6-alpine', '0.5.17'),
    /^This is PostgreSQL 18\.6, and the unit tests run on 18\.7, of @electric-sql\/pglite 0\.5\.17: PGlite 0\.5\.16 has 18\.6, and postgres:18\.7 is what this PGlite has\.$/,
  );
  says(
    await said('postgres:18.9-alpine', '0.5.17'),
    /no PGlite listed has 18\.9/,
  );
  says(
    await said('postgres:18.7-alpine', '0.5.18'),
    /^Which PostgreSQL @electric-sql\/pglite 0\.5\.18 has is not known here: add it to POSTGRES_OF/,
  );
  says(
    await said('postgres:latest', '0.5.17'),
    /^postgres:latest does not say which PostgreSQL it is/,
  );
  // An image of another name is read as its tag says PostgreSQL, where the rule knows how.
  says(
    await said(
      'timescale/timescaledb:2.21.2-pg18',
      '0.5.17',
      '17.6.2',
      'postgres',
    ),
    /^This is PostgreSQL 18, and pgsql-parser 17\.6\.2/,
  );
  for (const image of [
    'postgres:18-alpine',
    'timescale/timescaledb:2.21.2-pg18',
  ])
    says(
      await said(image, '0.5.17', '18.4.9'),
      /says PostgreSQL 18, and not which of it: .* or have them on the server, engine: 'postgres'/,
    );
  // Where the unit tests are on the server, they are of the image itself, and PGlite is not asked.
  for (const image of [
    'postgres:18-alpine',
    'timescale/timescaledb:2.21.2-pg18',
    'postgres:18.6',
  ])
    assert.deepEqual(await said(image, '0.5.17', '18.4.9', 'postgres'), []);
  says(
    await said('postgres:18.6', '0.5.17', '18.4.9', 'pglite'),
    /^This is PostgreSQL 18\.6, and the unit tests run on 18\.7/,
  );
  // And one it cannot read, or none, it refuses, rather than check nothing of it.
  for (const image of [
    'ghcr.io/someone/postgres:18.7',
    'mysql:8.4',
    'localhost:5000/postgres',
  ])
    says(
      await said(image, '0.5.17'),
      /is not known here: add .* to IMAGES in espalier\/compose\.yaml\.mjs/,
    );
  says(
    await saidOf(
      compose,
      'compose.yaml',
      'services:\n  database:\n    image: postgres:18.7\n',
      {
        'package.json': '{}',
      },
    ),
    /^compose\.yaml has no service db with an image/,
  );
  // The list is right of the version installed, which the unit tests start.
  const { devDependencies } = JSON.parse(
    await readFile('package.json', 'utf8'),
  );
  const installed = devDependencies['@electric-sql/pglite'];
  const { PGlite } = await import('@electric-sql/pglite');
  const pglite = await PGlite.create();
  const { rows } = await pglite.query('SHOW server_version');
  await pglite.close();
  assert.equal(compose.POSTGRES_OF[installed], rows[0].server_version);
});

test('the image is of one Node, runs what is built as another user than root, and is sent nothing else', async () => {
  const own = await readFile('docker/Dockerfile', 'utf8');
  const {
    http: { port },
  } = JSON.parse(await readFile('configs/production.json', 'utf8'));
  const otherPort = port === 80 ? 81 : 80;
  const said = (text, others = {}) =>
    saidOf(image, 'docker/Dockerfile', text, {
      'configs/production.json': JSON.stringify({ http: { port } }),
      '.nvmrc': '24.23.0\n',
      'package.json': JSON.stringify({ engines: { node: '>=24.11.1' } }),
      ...others,
    });
  assert.deepEqual(await said(own), []);
  for (const [from, to, what] of [
    [
      /^FROM .* AS build$/m,
      'FROM node:24-alpine AS build',
      /^Each stage is made FROM Node of an exact version/,
    ],
    [
      /^FROM .* AS build$/m,
      'FROM node:24.22.0-alpine AS build',
      /^What builds it is what runs it/,
    ],
    [/^RUN .*npm run build.*$/gm, '', /^It runs what is built/],
    [
      /^COPY --from=\w+ \S*dist \S*dist$/gm,
      'COPY src ./dist',
      /^It runs what is built/,
    ],
    [/^USER node$/m, '', /^It runs as the user node/],
    [/^USER node$/m, 'USER root', /^It runs as the user node/],
    [
      ' --omit=dev',
      '',
      /^It has the packages of package-lock\.json that the API runs with/,
    ],
    [
      '["dist/bin/serve.js"]',
      '["dist/bin/other.js"]',
      /^It runs a program with what traces it/,
    ],
    [
      '"--import", "./dist/bin/shared/tracing.js"',
      '"dist/bin/serve.js"',
      /^It runs a program with what traces it/,
    ],
    [
      `EXPOSE ${port}`,
      `EXPOSE ${otherPort}`,
      new RegExp(
        `^It exposes the port the API listens on there.*\`EXPOSE ${port}\`\\.$`,
      ),
    ],
  ]) {
    assert.notEqual(own.replace(from, to), own);
    says(await said(own.replace(from, to)), what);
  }
  says(
    await said(own, { '.nvmrc': '24.22.0\n' }),
    /^It is Node 24\.23\.0, and \.nvmrc says 24\.22\.0: what is verified is what runs/,
  );
  // In a monorepo workspace, .nvmrc may live at the repo root and build/copy commands target the workspace.
  const workspaceDockerfile = `FROM node:24.23.0-alpine AS build
WORKDIR /repo
COPY package.json package-lock.json ./
RUN npm ci --workspace @acme/api --ignore-scripts
RUN npm run build --workspace @acme/shared
RUN npm run build --workspace @acme/api
FROM node:24.23.0-alpine
WORKDIR /repo
COPY package.json package-lock.json ./
RUN npm ci --workspace @acme/api --omit=dev --ignore-scripts
COPY --from=build /repo/packages/shared/dist ./packages/shared/dist
COPY --from=build /repo/services/api/dist ./services/api/dist
WORKDIR /repo/services/api
USER node
EXPOSE ${port}
ENTRYPOINT ["node", "--enable-source-maps", "--import", "./dist/bin/shared/tracing.js"]
CMD ["dist/bin/serve.js"]
`;
  assert.deepEqual(
    await saidOf(image, 'docker/Dockerfile', workspaceDockerfile, {
      'configs/production.json': JSON.stringify({ http: { port } }),
      'package.json': JSON.stringify({ engines: { node: '>=24.11.1' } }),
    }),
    [],
  );
  for (const engines of ['>=26.0.0', '>=24.24.0', '>=24'])
    says(
      await said(own, {
        'package.json': JSON.stringify({ engines: { node: engines } }),
      }),
      /^It is Node 24\.23\.0, which engines of package\.json does not allow: >=/,
    );
  const sent = (text) =>
    saidOf(context, 'docker/Dockerfile.dockerignore', text);
  assert.deepEqual(await sent('# All of it.\n\n*\n!src\n'), []);
  says(await sent('node_modules\n.git\n'), /^It leaves everything out first/);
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

test("the example of a program's environment has the variables its schema says, and no other", async () => {
  const schema = await readFile('src/envs/serve.ts', 'utf8');
  const own = await readFile('envs/serve.env.example', 'utf8');
  const said = (text, program = 'serve') =>
    saidOf(example, `envs/${program}.env.example`, text, {
      captures: { program },
      'src/envs/serve.ts': schema,
    });
  assert.deepEqual(await said(own), []);
  says(
    await said(own.replace(/^DATABASE_URL=.*\n/m, '')),
    /^DATABASE_URL is not here, and src\/envs\/serve\.ts reads it/,
  );
  says(
    await said(`${own}HTTP_PORT=8797\n`),
    /^HTTP_PORT is not read by src\/envs\/serve\.ts/,
  );
  says(await said(own, 'report'), /^There is no src\/envs\/report\.ts/);
});

test('Node is one exact version, which the workflow runs on, and the hook checks', async () => {
  assert.deepEqual(await saidOf(node, '.nvmrc', '24.23.0\n'), []);
  for (const other of ['24\n', 'lts/*\n', 'v24.23.0\n', ''])
    says(await saidOf(node, '.nvmrc', other), /^It says Node's exact version/);
  if (existsSync('.github/workflows/verify.yml')) {
    const own = await readFile('.github/workflows/verify.yml', 'utf8');
    const said = (text) =>
      saidOf(workflow, '.github/workflows/verify.yml', text);
    assert.deepEqual(await said(own), []);
    says(
      await said(own.replace('- run: npm run verify', '- run: npm test')),
      /^A job runs all of it/,
    );
    says(
      await said(
        own.replace('node-version-file: .nvmrc', 'node-version: 24.23.0'),
      ),
      /^The job verify runs on the Node of \.nvmrc/,
    );
    says(
      await said(own.replace(/- run: npm ci.*\n(?=.*npm run lint)/, '')),
      /^The job locks installs the packages as package-lock\.json has them/,
    );
  }
  if (existsSync('.githooks/pre-commit')) {
    const hook = await readFile('.githooks/pre-commit', 'utf8');
    const hooked = (text) => saidOf(commit, '.githooks/pre-commit', text);
    assert.deepEqual(await hooked(hook), []);
    says(
      await hooked(hook.replace('npm run check 2>&1', 'true')),
      /^It runs `npm run check`/,
    );
    says(
      await hooked('#!/bin/sh\n# npm run check\n'),
      /^It runs `npm run check`/,
    );
  }
});

test('what is built is src/, by the settings the types are checked by', async () => {
  const own = JSON.parse(await readFile('tsconfig.build.json', 'utf8'));
  const said = (settings) =>
    saidOf(build, 'tsconfig.build.json', JSON.stringify(settings));
  assert.deepEqual(await said(own), []);
  assert.deepEqual(
    await said({
      ...own,
      compilerOptions: {
        ...own.compilerOptions,
        declaration: true,
        declarationMap: true,
      },
    }),
    [],
  );
  says(
    await said({ ...own, extends: undefined }),
    /^It extends \.\/tsconfig\.json/,
  );
  says(
    await said({
      ...own,
      compilerOptions: { ...own.compilerOptions, strict: false },
    }),
    /^strict is a setting of tsconfig\.json/,
  );
  says(
    await said({ ...own, include: ['src', 'scripts'] }),
    /^It builds src\/ into dist\//,
  );
});

if (existsSync('.github/dependabot.yml'))
  test('newer versions are proposed, but for the PGlite that changes with the database', async () => {
    const own = await readFile('.github/dependabot.yml', 'utf8');
    const said = (text) => saidOf(updates, '.github/dependabot.yml', text);
    assert.deepEqual(await said(own), []);
    says(
      await said(
        own.replace('package-ecosystem: npm', 'package-ecosystem: pip'),
      ),
      /^It proposes newer versions of what npm has/,
    );
    says(
      await said(own.replace(/^\s+- dependency-name: .*\n/m, '')),
      /^It leaves @electric-sql\/pglite alone/,
    );
  });

test('an integration test asks a database of its own, by what the API connects by', async () => {
  const said = (text) =>
    saidOf(together, 'test/integration/orders.test.ts', text);
  assert.deepEqual(
    await said(
      "import { testDatabase } from '../support/database.js';\nimport { connect } from '../../src/lib/database/connect.js';\nconst { url } = await testDatabase();\nconnect(url);",
    ),
    [],
  );
  says(
    await said("import pg from 'pg';"),
    /^It asks the database of testDatabase\(\).*never by pg itself\.$/,
  );
  for (const named of [
    "'postgres://api:api@127.0.0.1:5462/api'",
    '`postgresql://${host}/api`',
  ])
    says(await said(`connect(${named});`), /^It names no database/);
});

test('what a :check script runs writes by generated(), which is what checks', async () => {
  const own = JSON.parse(await readFile('package.json', 'utf8'));
  const said = (script) =>
    saidOf(commands, 'package.json', JSON.stringify(own), {
      ...SCRIPTS,
      'scripts/routes.ts': script,
    });
  assert.deepEqual(
    await said("import { generated } from './generated.js';"),
    [],
  );
  says(
    await said("import { writeFileSync } from 'node:fs';"),
    /^scripts\/routes\.ts writes its file by generated\(\).*otherwise routes:check finds nothing\.$/,
  );
});

test('a middleware is one declared with middleware, named as its file, and has a test', async () => {
  const said = (text) =>
    saidOf(through, 'src/middlewares/signedIn.ts', text, {
      captures: { middleware: 'signedIn' },
    });
  const own =
    "import { middleware } from '#src/lib/http/middleware.js';\nimport type { Context } from '#src/types.js';\nexport const signedIn = middleware({ answers: {}, run });";
  assert.deepEqual(await said(own), []);
  assert.deepEqual(await said(own.replace('signedIn =', 'known =')), [
    'This file exports signedIn and types: known goes in a file of its own, or is not exported.',
    'This file exports signedIn.',
  ]);
  says(
    await said(
      own.replace('middleware({ answers: {}, run })', '{ answers: {}, run }'),
    ),
    /^It is declared with middleware of lib\/http\/: export const signedIn = middleware\(/,
  );
  says(
    await said(`import { users } from '#src/clients/users/client.js';\n${own}`),
    /A middleware is of the library and what is shared/,
  );
  const tree = { 'src/middlewares/signedIn.ts': own };
  says(
    await saidOfAll(tested, tree),
    /^src\/middlewares\/signedIn\.ts: This middleware has no test: npx espalier create 'test\/unit\/middlewares\/signedIn\.test\.ts'/,
  );
  assert.deepEqual(
    await saidOfAll(tested, {
      ...tree,
      'test/unit/middlewares/signedIn.test.ts': '',
    }),
    [],
  );
});
