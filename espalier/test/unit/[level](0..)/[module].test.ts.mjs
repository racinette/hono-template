import { createTemplate } from 'espalier';
import { declarationOf } from '../../../../analysis/checks.mjs';
import {
  exportsOf,
  importsOf,
  isFileOf,
  isPackageOf,
  report,
  sourceOf,
} from '../../../../analysis/source.mjs';
import {
  answersOf,
  assertedIn,
  groupsIn,
  testsIn,
} from '../../../../analysis/tests.mjs';

export const description = 'the unit test of the file of src/ at its path';
export const guidance = `
It tests the file it is named for, \`src/\` for \`test/unit/\` and \`.ts\` for \`.test.ts\`, and reaches no service:
it imports no client as a program has it, \`src/clients/*/client.ts\`, nor what connects to the database, nor
Node's network or its processes, itself or through a file of \`test/support/\`. What needs one is an integration
test. One file is the exception, and no test imports it: \`test/support/onServer.ts\`, the database of the unit
tests on the server of \`compose.yaml\`, which \`pglite.ts\` gives where \`database.config.ts\` says
\`engine: 'postgres'\`, as its schema is more than PostgreSQL in the tests' own process runs.

An endpoint's is \`route.test.ts\`, in the folder of its method. Its group is named as the endpoint is asked,
\`describe('GET /api/orders/{order}', ...)\`, and for each status the endpoint declares in \`answers\` it has a
test named for it, which asserts it:

\`\`\`ts
test('404: where no order has the number', async () => {
  const answer = await route.handle(given.context, asked({ params: { order: 7n } }));
  assert.equal(answer.status, 404);
  assert.equal(answer.body.error, 'noSuchOrder');
});
\`\`\`

What \`handle\` is given and answers is typed by what the endpoint declares: the request as its schemas read
it, and the answer as one of its statuses, each with the body of its schema. Once \`assert.equal\` has said the
status, the body is that status's, and is read as it is, without a cast; a status it does not declare has no
body to read, and a request its schemas would not read does not compile.

It imports of \`src/routes/\` its own endpoint alone. A schema's is \`schema.test.ts\` beside it, where the schema
has a codec or a check of its own: both ways of a codec, and of a check a value it takes and one it refuses.
`;

/** What reaches a service: the clients and the connection as a program makes them, and Node's own ways out. */
const OF_A_SERVICE = {
  files: [
    'src/clients/*/client.ts',
    'src/lib/database/connect.ts',
    'src/bin/**',
  ],
  packages: [
    'pg',
    'node:child_process',
    'node:cluster',
    'node:dgram',
    'node:http',
    'node:http2',
    'node:https',
    'node:net',
    'node:tls',
  ],
};

const reaches = ({ from, path, typeOnly }) =>
  !typeOnly &&
  (path === undefined
    ? isPackageOf(from, OF_A_SERVICE.packages)
    : isFileOf(path, OF_A_SERVICE.files));

/**
 * The database of the unit tests on the server, which test/support/pglite.ts gives where database.config.ts
 * says `engine: 'postgres'`, and not otherwise: a project that says so has chosen that its unit tests need it.
 */
const BY_CHOICE = 'test/support/onServer.ts';

/** What a file of the tests reaches of a service, through the files of test/support/ it imports. */
async function reached(ctx, file, known = new Set()) {
  const found = [];
  for (const taken of importsOf(file)) {
    if (taken.path === BY_CHOICE && ctx.path !== BY_CHOICE) continue;
    if (reaches(taken)) found.push(taken.path ?? taken.from);
    const { path } = taken;
    if (!path?.startsWith('test/support/') || known.has(path)) continue;
    known.add(path);
    found.push(...(await reached(ctx, await sourceOf(ctx, path), known)));
  }
  return found;
}

/** No import of a unit test reaches a service, by itself or by what it imports of test/support/. */
async function requireNoService(ctx, file) {
  for (const taken of importsOf(file)) {
    const named = taken.path ?? taken.from;
    const through = taken.path?.startsWith('test/support/')
      ? await reached(ctx, await sourceOf(ctx, taken.path))
      : [];
    const [service] = reaches(taken) ? [named] : through;
    if (service !== undefined)
      report(
        ctx,
        taken.node,
        'needs-service',
        `${named === service ? named : `${named} reaches ${service}, which`} is of a service, and a unit test needs none: give the handler a client of the test's own and the database of test/support/pglite.ts, or put this in test/integration/.`,
      );
  }
}

/** The endpoint as it is asked: its method, and its path with each parameter in braces. */
const askedAs = (level) =>
  `${level.at(-1)} /${level
    .slice(1, -1)
    .map((step) => step.replace(/^\[(.+)\]$/, '{$1}'))
    .join('/')}`;

/** An endpoint's test is named as the endpoint is asked, and asserts each status it declares, in a test named for it. */
async function requireAnswers(ctx, file, source, level) {
  const title = askedAs(level);
  if (!groupsIn(file).some((each) => each.title === title))
    ctx.emit({
      code: 'endpoint-title',
      message: `Its tests are in a group named as the endpoint is asked: describe('${title}', ...).`,
    });
  const route = exportsOf(await sourceOf(ctx, source)).find(
    ({ name }) => name === 'route',
  );
  const answers = answersOf(declarationOf(route));
  if (answers === undefined) return;
  const tests = testsIn(file).map(({ node, title, body }) => ({
    node,
    status: Number(/^(\d{3}): /.exec(title ?? '')?.[1]),
    asserted: body ? assertedIn(body) : [],
  }));
  for (const status of answers)
    if (
      !tests.some(
        (each) => each.status === status && each.asserted.includes(status),
      )
    )
      ctx.emit({
        code: 'answer-untested',
        message: `${source} answers ${status}, and no test here is named '${status}: ...' and asserts that status.`,
      });
  for (const { node, status } of tests)
    if (!Number.isNaN(status) && !answers.includes(status))
      report(
        ctx,
        node,
        'answer-undeclared',
        `${source} declares no ${status}: its answers are ${answers.join(', ')}.`,
      );
}

export async function lint(ctx) {
  const { level, module } = ctx.captures;
  const source = `src/${[...level, module].join('/')}.ts`;
  const file = await sourceOf(ctx);
  await requireNoService(ctx, file);
  if (!(await ctx.files('src/**/*.ts')).includes(source)) {
    ctx.emit({
      code: 'mirror',
      message: `There is no ${source}: a unit test is of the file of src/ at its own path. What is of several files, or of a service, is in test/integration/.`,
    });
    return;
  }
  if (level[0] !== 'routes') return;
  const own = `src/${level.join('/')}/`;
  for (const { node, path } of importsOf(file))
    if (path?.startsWith('src/routes/') && !path.startsWith(own))
      report(
        ctx,
        node,
        'other-endpoint',
        `${path} is another endpoint's: a test is of its own, and puts rows in and reads them through the database.`,
      );
  if (module === 'route') await requireAnswers(ctx, file, source, level);
}

export const template = createTemplate(({ captures: { level, module } }) => {
  const root = '../'.repeat(level.length + 2);
  const support = `${'../'.repeat(level.length + 1)}support`;
  const source = `${root}src/${[...level, module].join('/')}.ts`;
  if (level[0] !== 'routes' || module !== 'route')
    return `import assert from 'node:assert/strict';
import { test } from 'node:test';
// TODO: what is tested, of ${source}

test('TODO: what it does, and of what', () => {
  assert.fail('TODO: call it, and compare what it gives with what is expected.');
});
`;
  const method = level.at(-1);
  const status = method === 'DELETE' ? 204 : 200;
  // What its schemas read, as the route's own template makes them: a text for each parameter of the path, and a body of nothing yet.
  const params = level
    .filter((step) => /^\[\w+\]$/.test(step))
    .map((step) => `${step.slice(1, -1)}: 'TODO'`);
  const request = [
    params.length > 0 && `params: { ${params.join(', ')} }`,
    ['POST', 'PUT', 'PATCH'].includes(method) && 'body: {}',
  ].filter(Boolean);
  return `import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';
import { route } from '${source}';
import { asked, context } from '${support}/context.ts';
import type { Given } from '${support}/context.ts';

describe('${askedAs(level)}', () => {
  let given: Given;
  beforeEach(async () => {
    // TODO: the clients the handler asks, each an object of the client's type: context({ prices }).
    given = await context();
  });

  // One test for each status of its answers, named for it.
  test('${status}: TODO what is answered, and of what', async () => {
    // TODO: the rows it reads, put in through given.db.
    const answer = await route.handle(
      given.context,
      // TODO: the request, each part as its schema reads it.
      asked(${request.length > 0 ? `{ ${request.join(', ')} }` : ''}),
    );
    assert.equal(answer.status, ${status});
    // answer.body is now that of a ${status}, as its schema holds it.
    assert.fail('TODO: what the body is, and what was written.');
  });
});
`;
});
