/**
 * How an empty database comes to have the schema, for what is no deployment: the tests, and `npm run db:types`.
 * `database.config.ts` says where the migrations are and what of them is run; this reads them as it says, and
 * gives the SQL. What runs the migrations on a database that is kept is no part of this.
 */
import { globSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { deparse, parse } from 'pgsql-parser';

/** What the SQL is run on: PostgreSQL in the process of a test, or the server of compose.yaml. */
export type Engine = 'pglite' | 'postgres';

type Parsed = NonNullable<Awaited<ReturnType<typeof parse>>['stmts']>[number];
/** A statement as PostgreSQL’s own parser reads it: `{ GrantStmt: { ... } }`. */
export type Ast = NonNullable<Parsed['stmt']>;

/** A statement of a migration: as it is written, as it is parsed, and the file it is of. */
export type Statement = {
  readonly sql: string;
  readonly ast: Ast;
  readonly file: string;
};

/** Where the schema comes from, and what the API has of it: `database.config.ts`. */
export type Source = {
  /**
   * The files of the migrations, as globs from the project’s folder, run in the order of their names; one that
   * begins with `!` leaves out what it matches, as the way down where that is a file of its own.
   */
  readonly migrations: readonly string[];
  /** What of a file is run, where it has more than the way up: the text before the mark of the way down. */
  readonly up?: (text: string, file: string) => string;
  /**
   * Called with each statement, for what an engine cannot run and nothing depends on, as a grant to a role
   * that is not there: undefined runs it as it is written, an empty list leaves it out, and a list of
   * statements runs those in its place. Every table, constraint and trigger stays: a schema with less is
   * another database than the one that is deployed.
   */
  readonly statement?: (
    statement: Statement,
    engine: Engine,
  ) => readonly Ast[] | undefined;
  /**
   * The tables the API generates types for with `npm run db:types`, `schema.table`, with `*` for any.
   * Omitted where another package owns the schema and exports `DB`.
   */
  readonly tables?: readonly string[];
  /**
   * What the unit tests and `npm run db:types` run the schema on: PostgreSQL in their own process, which is so
   * where this is left out and needs no service, or the server of compose.yaml, for a schema that the first
   * cannot run even with `statement`. They then need it started, `npm run db:up`, and so does `npm run check`.
   */
  readonly engine?: Engine;
};

/** What the unit tests and the types run on, as a source says, or leaves unsaid. */
export const engineOf = (source: Source): Engine => source.engine ?? 'pglite';

/** What of a file is between the mark of the way up and that of the way down: all of it where it has neither. */
const between =
  (up: RegExp, down: RegExp) =>
  (text: string): string => {
    const [, after = text] = text.split(up);
    return after.split(down)[0] ?? '';
  };

/**
 * The way up of a file that has the way down too, as the tools that write such files mark the two:
 * `up: ways.dbmate` in `database.config.ts`. A tool that is not here marks them its own way, which a function
 * of the project's own cuts by.
 */
export const ways = {
  /** `-- migrate:up` and `-- migrate:down`. */
  dbmate: between(/^-- migrate:up.*$/m, /^-- migrate:down.*$/m),
  /** `-- +goose Up` and `-- +goose Down`. */
  goose: between(/^-- \+goose Up.*$/m, /^-- \+goose Down.*$/m),
  /** `-- Up Migration` and `-- Down Migration`. */
  nodePgMigrate: between(/^-- Up Migration.*$/im, /^-- Down Migration.*$/im),
} satisfies { readonly [tool: string]: NonNullable<Source['up']> };

const PROJECT = path.resolve(import.meta.dirname, '..');

/** The files of the migrations, in the order of their names. */
export function filesOf(source: Source, root = PROJECT): readonly string[] {
  const [out, those] = [true, false].map((left) =>
    source.migrations
      .filter((glob) => glob.startsWith('!') === left)
      .map((glob) => (left ? glob.slice(1) : glob)),
  ) as [string[], string[]];
  const left = new Set(
    globSync(out, { cwd: root }).map((file) => path.resolve(root, file)),
  );
  return globSync(those, { cwd: root })
    .map((file) => path.resolve(root, file))
    .filter((file) => !left.has(file))
    .sort((one, other) => {
      const [a, b] = [path.basename(one), path.basename(other)];
      return a < b ? -1 : a > b ? 1 : one < other ? -1 : 1;
    });
}

/** A file’s statements as the source would have them run on an engine. */
async function filtered(
  text: string,
  file: string,
  engine: Engine,
  statement: NonNullable<Source['statement']>,
): Promise<string> {
  const bytes = Buffer.from(text);
  const run: string[] = [];
  for (const each of (await parse(text)).stmts ?? []) {
    if (each.stmt === undefined) continue;
    const from = each.stmt_location ?? 0;
    const to = each.stmt_len ? from + each.stmt_len : bytes.length;
    const sql = bytes.subarray(from, to).toString().trim();
    const instead = statement({ sql, ast: each.stmt, file }, engine);
    // One that is left as it is runs as it is written, so nothing of it is read and written again.
    if (instead === undefined) run.push(sql);
    else for (const ast of instead) run.push(await deparse(ast));
  }
  return run.map((sql) => `${sql.replace(/;\s*$/, '')};\n`).join('');
}

/** The SQL that gives an empty database the schema, on an engine: none where there is no migration yet. */
export async function schemaOf(
  source: Source,
  engine: Engine,
  root = PROJECT,
): Promise<string> {
  const files = filesOf(source, root);
  const texts: string[] = [];
  for (const file of files) {
    const all = readFileSync(file, 'utf8');
    const up = source.up ? source.up(all, file) : all;
    texts.push(
      source.statement
        ? await filtered(up, file, engine, source.statement)
        : up,
    );
  }
  return texts.join('\n');
}
