/** The types that are generated of a database: of the tables that are named, in whatever schema they are. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { typesOf } from '../../scripts/database-types.js';
import { migrated, start } from '../support/inProcess.js';

test('the types are of the tables that are named, a schema’s under its name, with the domains of their columns', async () => {
  const { pglite, db } = await start();
  try {
    await pglite.exec(`
      CREATE DOMAIN code AS text CHECK (VALUE ~ '^[A-Z]+$');
      CREATE TABLE shops (shop code PRIMARY KEY, name text NOT NULL);
      CREATE TABLE unnamed (a int);
      CREATE SCHEMA billing;
      CREATE DOMAIN billing.cents AS bigint CHECK (VALUE >= 0);
      CREATE TABLE billing.invoices (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        shop code NOT NULL REFERENCES public.shops,
        owed billing.cents NOT NULL DEFAULT 0,
        paid billing.cents
      );
      CREATE TABLE billing.unnamed (a int);`);
    const code = await typesOf(db, ['public.shops', 'billing.invoices']);
    assert.match(
      code,
      /export interface Shops \{\n {2}name: string;\n {2}shop: Code;\n\}/,
    );
    assert.match(
      code,
      /export interface BillingInvoices \{\n {2}id: Generated<bigint>;\n {2}owed: Generated<Cents>;\n {2}paid: Cents \| null;\n {2}shop: Code;\n\}/,
    );
    assert.match(
      code,
      /"billing\.invoices": BillingInvoices;\n {2}shops: Shops;/,
    );
    assert.doesNotMatch(code, /unnamed/i);
    assert.match(code, /import type \{ Cents, Code \} from "\.\/types\.js";/);
    // And every schema's tables, by a pattern.
    const all = await typesOf(db, ['public.*', 'billing.*']);
    assert.match(all, /"billing\.unnamed": BillingUnnamed;/);
    assert.match(all, /unnamed: Unnamed;/);
    // What the tests have between them takes every schema out, and not `public` alone.
    await migrated(pglite);
    const { rows } = await pglite.query(
      `SELECT nspname FROM pg_namespace WHERE nspname = 'billing'
       UNION ALL SELECT typname FROM pg_type WHERE typname = 'code'`,
    );
    assert.deepEqual(rows, []);
  } finally {
    await pglite.close();
  }
});
