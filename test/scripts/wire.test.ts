/** `scripts/wire.ts`: what a client imports of the API, with each `.wire.ts` in its place. */
import assert from 'node:assert/strict';
import {
  existsSync,
  globSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { test } from 'node:test';
import type { z } from 'zod';
import { wire } from '../../scripts/wire.js';

const here = path.resolve(import.meta.dirname, '../..');

function nodeModulesOf(from: string): string {
  for (let dir = from; ; dir = path.dirname(dir)) {
    const candidate = path.join(dir, 'node_modules');
    if (existsSync(candidate)) return candidate;
    if (path.dirname(dir) === dir)
      throw new Error(`node_modules not found above ${from}.`);
  }
}

/** A project of these files, with the packages of this one. */
function projectOf(files: Record<string, string>): string {
  const root = mkdtempSync(path.join(tmpdir(), 'wire-'));
  symlinkSync(nodeModulesOf(here), path.join(root, 'node_modules'));
  writeFileSync(path.join(root, 'package.json'), '{ "type": "module" }\n');
  writeFileSync(
    path.join(root, 'tsconfig.json'),
    readFileSync(path.join(here, 'tsconfig.json')),
  );
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), text);
  }
  return root;
}

const TYPES =
  "import type { z } from 'zod';\nexport type JsonSchema = z.ZodType;\n";

test("the project's schemas are each written, and lead nowhere else", () => {
  const out = `dist/wire-test-${String(process.pid)}`;
  try {
    const written = wire(here, out);
    const endpoints = globSync('src/routes/**/schema.ts', { cwd: here }).map(
      (file) => path.relative('src', file).replace(/\.ts$/, ''),
    );
    for (const endpoint of endpoints)
      for (const kind of ['.js', '.d.ts'])
        assert.ok(written.includes(`${endpoint}${kind}`), endpoint + kind);
    assert.ok(!written.some((file) => file.includes('.wire.')));
    for (const file of written) {
      const text = readFileSync(path.join(here, out, file), 'utf8');
      assert.doesNotMatch(text, /#src\/|from 'node:|database\//, file);
    }
  } finally {
    rmSync(path.join(here, out), { recursive: true, force: true });
  }
});

test('a client reads a codec and a cursor as the JSON they are written as', async () => {
  // A cursor as a project writes one: opaque text to a client, its position to the server.
  const root = projectOf({
    'src/shared/schemas/cursor.wire.ts':
      "import { z } from 'zod';\nexport const cursorOf = (_position: z.ZodObject) => z.string();\n",
    'src/shared/schemas/cursor.ts':
      "import { z } from 'zod';\nimport * as wire from './cursor.wire.js';\nexport const cursorOf = <P extends z.ZodObject>(position: P) => z.codec(wire.cursorOf(position), position, { decode: (text) => JSON.parse(atob(text)) as z.input<P>, encode: (at) => btoa(JSON.stringify(at)) });\n",
    'src/shared/schemas/stored.wire.ts':
      "import { z } from 'zod';\nexport const momentSchema = z.iso.datetime();\n",
    'src/shared/schemas/stored.ts':
      "import { z } from 'zod';\nimport * as wire from './stored.wire.js';\nexport const momentSchema = z.codec(wire.momentSchema, z.date(), { decode: (text) => new Date(text), encode: (at) => at.toISOString() });\n",
    'src/routes/api/a/GET/schema.ts':
      "import { z } from 'zod';\nimport { cursorOf } from '#src/shared/schemas/cursor.js';\nimport { momentSchema } from '#src/shared/schemas/stored.js';\nconst placeSchema = z.object({ at: momentSchema });\nexport const answerSchema = z.object({ at: momentSchema, next: cursorOf(placeSchema).nullable() });\n",
  });
  try {
    wire(root);
    const { answerSchema } = (await import(
      pathToFileURL(path.join(root, 'dist/wire/routes/api/a/GET/schema.js'))
        .href
    )) as { answerSchema: z.ZodType };
    // What the server holds as a position or a Date, a client has as the text it is.
    const page = { at: '2026-01-01T20:00:00.000Z', next: 'eyJhdCI6MX0' };
    assert.deepEqual(answerSchema.parse(page), page);
    assert.match(
      readFileSync(
        path.join(root, 'dist/wire/routes/api/a/GET/schema.d.ts'),
        'utf8',
      ),
      /at: z\.ZodISODateTime;\s*next: z\.ZodNullable<z\.ZodString>/,
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('a schema that reaches what is the server’s is refused, and nothing is written', () => {
  const root = projectOf({
    'src/lib/http/types.ts': TYPES,
    'src/shared/schemas/stored.ts':
      "import { gzipSync } from 'node:zlib';\nimport { z } from 'zod';\nexport const bytesSchema = z.string().transform((text) => gzipSync(text));\n",
    'src/routes/api/a/GET/schema.ts':
      "import { bytesSchema } from '#src/shared/schemas/stored.js';\nexport const answerSchema = bytesSchema;\n",
  });
  try {
    assert.throws(
      () => wire(root),
      /src\/routes\/api\/a\/GET\/schema\.ts → src\/shared\/schemas\/stored\.ts: src\/shared\/schemas\/stored\.ts imports node:zlib, which a browser has not/,
    );
    assert.ok(!existsSync(path.join(root, 'dist/wire')));

    // Its .wire.ts stands in its place, and what it imports is then not reached.
    writeFileSync(
      path.join(root, 'src/shared/schemas/stored.wire.ts'),
      "import { z } from 'zod';\nexport const bytesSchema = z.base64();\n",
    );
    writeFileSync(
      path.join(root, 'src/shared/schemas/stored.ts'),
      "import { z } from 'zod';\nimport { sizeOf } from '#src/database/sizes.js';\nexport const bytesSchema = z.base64().refine((text) => sizeOf(text) > 0);\n",
    );
    assert.deepEqual(wire(root), [
      'routes/api/a/GET/schema.d.ts',
      'routes/api/a/GET/schema.js',
      'shared/schemas/stored.d.ts',
      'shared/schemas/stored.js',
    ]);
    assert.doesNotMatch(
      readFileSync(
        path.join(root, 'dist/wire/routes/api/a/GET/schema.js'),
        'utf8',
      ),
      /#src/,
    );

    // What has none, and is no schema, is the server's.
    rmSync(path.join(root, 'src/shared/schemas/stored.wire.ts'));
    assert.throws(() => wire(root), /src\/database\/sizes\.ts is the server's/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('what a browser has not does not compile, as Node is not there', () => {
  const root = projectOf({
    'src/routes/api/a/GET/schema.ts':
      "import { z } from 'zod';\nexport const answerSchema = z.string().refine((text) => Buffer.byteLength(text) < 10);\n",
  });
  try {
    assert.throws(
      () => wire(root),
      /does not compile[\s\S]*Cannot find name 'Buffer'/,
    );
    assert.ok(!existsSync(path.join(root, 'dist/wire')));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
