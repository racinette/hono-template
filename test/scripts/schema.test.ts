/** What reads the migrations as database.config.ts says: which files, what of each, and which statements. */
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, describe, test } from 'node:test';
import { filesOf, schemaOf, ways } from '../../scripts/schema.js';
import type { Source } from '../../scripts/schema.js';
import { start } from '../support/inProcess.js';

describe('the schema as database.config.ts has it', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'schema-'));
  after(() => {
    rmSync(root, { recursive: true });
  });
  const written = (files: Readonly<Record<string, string>>) => {
    for (const [name, text] of Object.entries(files)) {
      mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
      writeFileSync(path.join(root, name), text);
    }
  };
  written({
    'own/0002_b.sql': 'CREATE TABLE b (a int REFERENCES a);',
    'own/0001_a.sql': 'CREATE TABLE a (a int PRIMARY KEY);',
    'own/0001_a.down.sql': 'DROP TABLE a;',
    'own/notes.txt': 'No migration.',
    'other/0003_c.sql':
      '-- migrate:up\nCREATE TABLE c (c text);\n-- migrate:down\nDROP TABLE c;\n',
  });
  const source = (more: Partial<Source> = {}): Source => ({
    migrations: ['own/*.sql', 'other/*.sql', '!**/*.down.sql'],
    tables: ['public.*'],
    ...more,
  });
  const names = (given: Source) =>
    filesOf(given, root).map((file) => path.relative(root, file));

  test('is of the files its globs name, but those it leaves out, in the order of their names wherever they are', () => {
    assert.deepEqual(names(source()), [
      'own/0001_a.sql',
      'own/0002_b.sql',
      'other/0003_c.sql',
    ]);
    assert.deepEqual(names(source({ migrations: ['own/*.sql'] })), [
      'own/0001_a.down.sql',
      'own/0001_a.sql',
      'own/0002_b.sql',
    ]);
  });

  test('is each file as it is written, or what of it is the way up', async () => {
    const whole = await schemaOf(
      source({ migrations: ['other/*.sql'] }),
      'pglite',
      root,
    );
    assert.match(whole, /DROP TABLE c/);
    const up = (text: string) => text.split('-- migrate:down')[0] ?? '';
    const cut = await schemaOf(source({ up }), 'pglite', root);
    assert.doesNotMatch(cut, /DROP TABLE/);
    assert.ok(cut.indexOf('TABLE a') < cut.indexOf('TABLE b'));
    assert.ok(cut.indexOf('TABLE b') < cut.indexOf('TABLE c'));
  });

  test('knows the way up of a file as the tools mark it, and has all of a file that marks none', () => {
    const made = 'CREATE TABLE c (c text);';
    const files = {
      dbmate: `-- migrate:up transaction:false\n${made}\n\n-- migrate:down\nDROP TABLE c;\n`,
      goose: `-- +goose Up\n${made}\n-- +goose Down\nDROP TABLE c;\n`,
      nodePgMigrate: `-- Up Migration\n${made}\n-- Down Migration\nDROP TABLE c;\n`,
    };
    for (const [tool, text] of Object.entries(files))
      assert.equal(ways[tool as keyof typeof ways](text).trim(), made, tool);
    // One with the way up alone, marked or not.
    assert.equal(ways.dbmate(`-- migrate:up\n${made}`).trim(), made);
    assert.equal(ways.goose(made), made);
  });

  test('is nothing where no file is a migration yet', async () => {
    const none = source({ migrations: ['none/*.sql'] });
    assert.equal(await schemaOf(none, 'pglite', root), '');
  });

  test('reads migrations from a sibling folder or an absolute glob without needing tables', () => {
    const project = path.join(root, 'nested');
    mkdirSync(project, { recursive: true });
    const sibling: Source = {
      migrations: ['../own/*.sql', '!../**/*.down.sql'],
    };
    assert.deepEqual(
      filesOf(sibling, project).map((file) => path.relative(root, file)),
      ['own/0001_a.sql', 'own/0002_b.sql'],
    );
    const absolute: Source = {
      migrations: [path.join(root, 'other', '*.sql')],
    };
    assert.deepEqual(
      filesOf(absolute, project).map((file) => path.relative(root, file)),
      ['other/0003_c.sql'],
    );
  });

  test('has each statement run as it is written, left out, or others run in its place, as the engine needs', async () => {
    written({
      'tool/0001.sql': `
        -- Who may read.
        CREATE TABLE prices (cents int NOT NULL,  note text DEFAULT 'a;b');
        GRANT SELECT ON prices TO readers;
        ALTER TABLE prices OWNER TO owner;
        CREATE FUNCTION doubled(cents int) RETURNS int LANGUAGE sql AS $$ SELECT cents * 2; $$;`,
    });
    const seen: string[] = [];
    const given = source({
      migrations: ['tool/*.sql'],
      statement: ({ sql, ast, file }, engine) => {
        seen.push(`${path.basename(file)} ${Object.keys(ast).join()}`);
        if (engine === 'postgres') return undefined;
        if ('GrantStmt' in ast) return [];
        if (!sql.startsWith('ALTER TABLE prices OWNER')) return undefined;
        // In place of who owns it, something the engine can run: the statement, parsed, with another name.
        return [
          JSON.parse(
            JSON.stringify(ast).replace('"owner"', '"postgres"'),
          ) as typeof ast,
        ];
      },
    });
    const inProcess = await schemaOf(given, 'pglite', root);
    assert.deepEqual(seen, [
      '0001.sql CreateStmt',
      '0001.sql GrantStmt',
      '0001.sql AlterTableStmt',
      '0001.sql CreateFunctionStmt',
    ]);
    // What is left as it is, is as it was written, to the space.
    assert.match(
      inProcess,
      /\(cents int NOT NULL, {2}note text DEFAULT 'a;b'\);/,
    );
    assert.match(inProcess, /\$\$ SELECT cents \* 2; \$\$;/);
    assert.doesNotMatch(inProcess, /GRANT/);
    assert.match(inProcess, /ALTER TABLE prices\s+OWNER TO postgres;/);
    const onServer = await schemaOf(given, 'postgres', root);
    assert.match(onServer, /GRANT SELECT ON prices TO readers;/);
    assert.match(onServer, /OWNER TO owner;/);
    // And PostgreSQL in this process runs what is left, which it could not run all of.
    const { pglite } = await start();
    try {
      await assert.rejects(
        pglite.exec(onServer),
        /role "readers" does not exist/,
      );
      await pglite.exec(`DROP TABLE IF EXISTS prices;\n${inProcess}`);
      const { rows } = await pglite.query('SELECT doubled(4) AS doubled');
      assert.deepEqual(rows, [{ doubled: 8 }]);
    } finally {
      await pglite.close();
    }
  });
});
