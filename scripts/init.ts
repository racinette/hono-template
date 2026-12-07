/**
 * Makes a project of the template, once: `npm run init -- --name my-project`. It takes the example out,
 * gives the project its name, locks its rules, and takes itself out. Everything is read and checked before anything is
 * written, and it runs only where git has all there is.
 */
import { execFileSync } from 'node:child_process';
import {
  existsSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const TEMPLATE = 'hono-template';

/** The example's files and folders, and this script's. */
const REMOVED = [
  'espalier/migrations/00001_films.sql.mjs',
  'espalier/src/routes/api/films',
  'envs/key.env.example',
  'migrations/00001_films.sql',
  'migrations/00002_api_keys.sql',
  'migrations/00003_bookings.sql',
  'src/bin/key.ts',
  'src/clients/cache',
  'src/clients/posters',
  'src/clients/reviews',
  'src/database/domains.ts',
  'src/envs/key.ts',
  'src/middlewares/alone.ts',
  'src/middlewares/inSnapshot.ts',
  'src/middlewares/inTransaction.ts',
  'src/middlewares/keyed.ts',
  'src/middlewares/limited.ts',
  'src/middlewares/signedIn.ts',
  'src/routes/api/films',
  'src/shared/functions/keyHash.ts',
  'src/shared/functions/noSuchFilm.ts',
  'src/shared/functions/noSuchScreening.ts',
  'src/shared/queries/filmNamed.ts',
  'src/shared/queries/screeningOf.ts',
  'src/shared/schemas/films.ts',
  'src/shared/sql/arrayOf.ts',
  'test/integration/clients',
  'test/integration/events.test.ts',
  'test/integration/films.test.ts',
  'test/integration/key.test.ts',
  'test/unit/envs/key.test.ts',
  'test/support/films.ts',
  'test/support/reviews.ts',
  'test/unit/database',
  'test/unit/middlewares/alone.test.ts',
  'test/unit/middlewares/inSnapshot.test.ts',
  'test/unit/middlewares/inTransaction.test.ts',
  'test/unit/middlewares/keyed.test.ts',
  'test/unit/middlewares/limited.test.ts',
  'test/unit/middlewares/signedIn.test.ts',
  'test/unit/routes/api/films',
  'test/unit/shared/functions',
  'test/unit/shared/queries',
  'test/unit/shared/sql',
  'espalier/scripts/init.ts.mjs',
  'espalier/test/init',
  'scripts/init.ts',
  'test/init',
];

/** The files that have the template's name in them, which becomes the project's. */
const NAMED = [
  'compose.yaml',
  'espalier.config.yaml',
  'package-lock.json',
  'package.json',
  'src/app.ts',
  'src/bin/shared/tracing.ts',
  'src/lib/programs/log.ts',
];

/** What other files have of the example and of this script: a text each has once, and what is there instead. */
const CUT: readonly (readonly [file: string, text: string, instead: string])[] =
  [
    ['package.json', '    "init": "tsx scripts/init.ts",\n', ''],
    [
      'package.json',
      '    "key": "tsx --env-file-if-exists=envs/key.env src/bin/key.ts",\n',
      '',
    ],
    [
      'package.json',
      '    "test:init": "node --import tsx --test test/init/init.test.ts",\n',
      '',
    ],
    ['package.json', ' && npm run test:init', ''],
    ['espalier/package.json.mjs', ", 'test:init'", ''],
    [
      'espalier/src/routes/[segment]+/ESPALIER.mjs',
      "'src/routes/api/films/[film]/GET/'",
      "'src/routes/api/status/GET/'",
    ],
    [
      'src/app.ts',
      'A cinema’s films, and when they are shown.',
      'TODO: what it serves.',
    ],
    [
      'src/shared/schemas/stored.ts',
      `import { slug } from '#src/database/domains.js';
import type { Slug } from '#src/database/types.js';
`,
      '',
    ],
    [
      'src/shared/schemas/stored.ts',
      `
/** A name as a URL has it: written in lower case, and read in any. */
export const slugSchema = z.codec(
  z
    .string()
    .regex(/^[A-Za-z0-9]+(-[A-Za-z0-9]+)*$/)
    .max(100),
  z.custom<Slug>(),
  {
    decode: (text) => slug(text.toLowerCase()),
    encode: (name) => name,
  },
) satisfies JsonSchema;
`,
      '',
    ],
    [
      'src/database/types.ts',
      `
declare const brand: unique symbol;
type Brand<T, Name extends string> = T & { readonly [brand]: Name };

/** A name as a URL has it: lower case, with dashes, and a hundred characters at most. */
export type Slug = Brand<string, 'slug'>;
`,
      '',
    ],
    [
      'envs/serve.env.example',
      'REVIEWS_URL=http://127.0.0.1:8798\nCACHE_URL=redis://127.0.0.1:6392\n',
      '',
    ],
    [
      'compose.yaml',
      `  cache:
    image: redis:8.12.1-alpine
    ports:
      - '127.0.0.1:6392:6379'
    healthcheck:
      test: ['CMD', 'redis-cli', 'ping']
      interval: 1s
      timeout: 3s
      retries: 60
`,
      '',
    ],
    [
      'src/envs/serve.ts',
      `  /** The origin of the service that knows what the critics say. */
  REVIEWS_URL: z.url(),
  /** The Redis that keeps for a while what the critics said. */
  CACHE_URL: z.url(),
`,
      '',
    ],
    ...(
      [
        ['local', 600, 'var/posters'],
        ['production', 600, '/tmp/posters'],
        ['test', 1000000, 'var/posters'],
      ] as const
    ).map(
      ([environment, asks, posters]) =>
        [
          `configs/${environment}.json`,
          `,
  "reviews": { "timeoutMs": 2000 },
  "cache": {
    "timeoutMs": 500,
    "keptSeconds": 300,
    "asksPerMinute": ${String(asks)},
    "callerSeconds": 60,
    "lockSeconds": 30
  },
  "posters": { "directory": "${posters}" }`,
          '',
        ] as const,
    ),
    [
      '.gitignore',
      '\n# What the example keeps on this machine: the posters.\nvar/\n',
      '',
    ],
    [
      'src/config.ts',
      '    reviews: reviewsSchema,\n    cache: cacheSchema,\n    posters: postersSchema,\n',
      '',
    ],
    [
      'src/config.ts',
      `const reviewsSchema = z
  .strictObject({
    timeoutMs: z
      .number()
      .int()
      .positive()
      .describe('How long an answer is waited for, in milliseconds.'),
  })
  .readonly()
  .describe('How the service that has the reviews is asked.');

const cacheSchema = z
  .strictObject({
    timeoutMs: z
      .number()
      .int()
      .positive()
      .describe('How long an answer is waited for, in milliseconds.'),
    keptSeconds: z
      .number()
      .int()
      .positive()
      .describe('How long what the critics said is kept.'),
    asksPerMinute: z
      .number()
      .int()
      .positive()
      .describe(
        'How many requests are answered from one address in a minute, and of one caller.',
      ),
    callerSeconds: z
      .number()
      .int()
      .positive()
      .describe(
        'How long whose a key is is kept, and so how long a key that is taken back still lets its caller on.',
      ),
    lockSeconds: z
      .number()
      .int()
      .positive()
      .describe(
        'How long a lock is held at most, after which it is let go, whatever holds it.',
      ),
  })
  .readonly()
  .describe('How the cache is asked.');

const postersSchema = z
  .strictObject({
    directory: z
      .string()
      .min(1)
      .describe(
        'The directory the posters are files of, which is made where it is not there.',
      ),
  })
  .readonly()
  .describe('Where the posters are kept.');

`,
      '',
    ],
    [
      'src/bin/shared/dependencies.ts',
      "import { cache } from '#src/clients/cache/client.js';\nimport { posters } from '#src/clients/posters/client.js';\nimport { reviews } from '#src/clients/reviews/client.js';\n",
      '',
    ],
    [
      'src/bin/shared/dependencies.ts',
      '    cache: cache({ url: env.CACHE_URL, ...config.cache }),\n    posters: posters(config.posters),\n    reviews: reviews({ url: env.REVIEWS_URL, ...config.reviews }),\n',
      '',
    ],
    [
      'src/methods.ts',
      "import { alone } from './middlewares/alone.js';\nimport { inSnapshot } from './middlewares/inSnapshot.js';\nimport { inTransaction } from './middlewares/inTransaction.js';\nimport { keyed } from './middlewares/keyed.js';\nimport { limited } from './middlewares/limited.js';\nimport { signedIn } from './middlewares/signedIn.js';\n",
      '',
    ],
    [
      'src/methods.ts',
      `/** Whoever asks is counted by where they ask from, and who writes is known, and counted again as who they are. */
const counted = open.through(limited);
export const { GET } = counted;
/** What reads in several queries reads the database as it was when asked: its handler has \`tx\`, and no \`db\`. */
export const consistent = counted.through(inSnapshot);
const known = counted.through(signedIn).through(limited);
/** What adds something does all of it or none: its handler has \`tx\`, and no \`db\`. */
const whole = known.through(inTransaction);
export const { POST } = whole;
/** What must not be done twice where it is sent twice is named by its caller: its handler has \`key\`. */
export const once = whole.through(keyed);
/** What changes what a URL names is alone with it. */
export const { PUT, PATCH, DELETE } = known.through(alone);
`,
      'export const { GET, POST, PUT, PATCH, DELETE } = open;\n',
    ],
    [
      'src/types.ts',
      "import type { Cache } from './clients/cache/types.js';\nimport type { Posters } from './clients/posters/types.js';\nimport type { Reviews } from './clients/reviews/types.js';\n",
      '',
    ],
    [
      'src/types.ts',
      `/** A client of each service the API asks, by the name a handler has it by. */
export type Clients = {
  readonly cache: Cache;
  readonly posters: Posters;
  readonly reviews: Reviews;
};
`,
      `/** A client of each service the API asks, by the name a handler has it by: none yet, \`{ readonly prices: Prices }\` with one. */
export type Clients = object;
`,
    ],
  ];

/** The modules of the files that hold the rules up, which are frozen with them. */
const FROZEN = [
  'espalier/src/lib/ESPALIER.mjs',
  'espalier/test/unit/lib/ESPALIER.mjs',
  'espalier/.githooks/pre-commit.mjs',
  'espalier/.github/workflows/verify.yml.mjs',
  'espalier/eslint.config.js.mjs',
  'espalier/scripts/lint.ts.mjs',
  'espalier/tsconfig.json.mjs',
];

/** The folder of the espalier's modules that stays open: an endpoint is declared with the work that adds it. */
const OPEN = 'espalier/src/routes/api/ESPALIER.mjs';

/** What is there instead of the example's. */
const written = (name: string): Readonly<Record<string, string>> => ({
  // So that git has the folder the first migration goes to.
  'migrations/.gitkeep': '',
  // As `npm run db:types` writes it of no migration.
  'src/database/types.gen.ts':
    '/** Generated by `npm run db:types`. It is never edited. */\nexport interface DB {}\n',
  'README.md': `# ${name}

An HTTP API with Hono, Zod and Kysely over PostgreSQL. What belongs where is in \`AGENTS.md\`, which is
generated from \`espalier/\` and checked.

**Anyone who reaches the API may ask and write** whatever an endpoint of it has, until a middleware of
\`src/middlewares/\` checks who may, which \`src/methods.ts\` puts the endpoints behind. Pages of any origin may ask it, \`http.origins\` of the configuration, which is right only while no cookie identifies anybody.

It needs the Node \`.nvmrc\` says, and Docker for the database.

\`\`\`sh
npm ci --ignore-scripts
npm run hooks          # once in a clone: git runs npm run check before each commit
npm run verify         # every check and test; it starts the database

cp envs/serve.env.example envs/serve.env
npm run db:reset       # the database of this machine has the schema, and no row
npm run serve          # http://127.0.0.1:8797/api/docs
\`\`\`

\`npm run build\` writes \`dist/\`, the JavaScript of \`src/\`; everything above runs the TypeScript itself, by
\`tsx\`. \`npm run image\` builds the image of the API, \`docker/Dockerfile\`, which a deployment runs
with \`ENVIRONMENT=production\` and its own \`DATABASE_URL\`. Nothing here runs a migration on a database that is
kept: the files of \`migrations/\` are in the form goose reads, \`goose -dir migrations postgres "$DATABASE_URL" up\`,
and \`database.config.ts\` says where they are, and how the tests read them.

The rules in \`espalier/\` are locked, but for the declarations of endpoints, and the files that hold them up are
frozen, as is the library, \`src/lib/\`, with its tests. \`npm run architecture:unlock\` lets the next commit change them. It is for a person to run.
`,
});

function stop(why: string): never {
  process.stderr.write(`${why}\n`);
  process.exit(1);
}

const [flag, name = '', ...others] = process.argv.slice(2);
if (
  flag !== '--name' ||
  others.length > 0 ||
  !/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(name)
)
  stop(
    'Usage: npm run init -- --name my-project (lower case letters, digits and single dashes).',
  );

try {
  for (const used of ['espalier', 'prettier']) import.meta.resolve(used);
} catch {
  stop('Run npm ci --ignore-scripts first.');
}
const git = (...args: string[]): string =>
  execFileSync('git', args, { cwd: root, encoding: 'utf8' });
try {
  git('rev-parse', '--verify', '--quiet', 'HEAD');
} catch {
  stop('Commit the template first, in the repository of the project.');
}
const changed = git('status', '--porcelain', '--', '.');
if (changed !== '')
  stop(`Commit or discard these first, as files are taken out:\n${changed}`);

const texts = new Map<string, string>();
const textOf = (file: string): string =>
  texts.get(file) ?? readFileSync(path.join(root, file), 'utf8');
for (const file of REMOVED)
  if (!existsSync(path.join(root, file)))
    stop(`${file} is not there any more: nothing was changed.`);
for (const [file, text, instead] of CUT) {
  const [before = '', after, ...more] = textOf(file).split(text);
  if (after === undefined || more.length > 0)
    stop(`${file} is not the template's any more: nothing was changed.`);
  texts.set(file, `${before}${instead}${after}`);
}
for (const file of NAMED)
  texts.set(file, textOf(file).replaceAll(TEMPLATE, name));
for (const [file, text] of Object.entries(written(name))) texts.set(file, text);
for (const file of FROZEN)
  texts.set(file, `${textOf(file)}export const frozen = true;\n`);
texts.set(OPEN, `${textOf(OPEN)}export const locked = false;\n`);
const RULES = 'espalier/ESPALIER.mjs';
texts.set(RULES, `export const locked = true;\n${textOf(RULES)}`);

for (const [file, text] of texts) writeFileSync(path.join(root, file), text);
for (const file of REMOVED) {
  rmSync(path.join(root, file), { recursive: true });
  const folder = path.join(root, path.dirname(file));
  if (existsSync(folder) && readdirSync(folder).length === 0)
    rmSync(folder, { recursive: true });
}
// The commit that locks the rules changes them.
for (const script of [
  'routes',
  'openapi',
  'fmt',
  'guidance',
  'architecture:unlock',
])
  execFileSync('npm', ['run', '--silent', script], {
    cwd: root,
    stdio: ['ignore', 'ignore', 'inherit'],
  });

process.stdout
  .write(`This is ${name} now, with the two endpoints it needs, /api/alive and /api/status.

- Say what it serves in src/app.ts, and commit.
- npm run hooks has git run npm run check before each commit.
- The rules are locked from that commit on: npm run architecture:unlock lets one commit change them.
- src/routes/AGENTS.md says how an endpoint is added, src/clients/AGENTS.md a service it asks, and
  migrations/ is where its tables go.
`);
