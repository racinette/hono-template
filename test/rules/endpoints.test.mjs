/** An endpoint: how its route is declared, what its schemas are written as, and that its errors are answers. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as errors from '../../espalier/src/[...path]/errors.mjs';
import * as schemas from '../../espalier/src/[...path]/schemas.mjs';
import * as route from '../../espalier/src/routes/[segment]+/route.ts.mjs';
import { saidOf, says } from './rules.mjs';

const PATH = 'src/routes/api/orders/route.ts';
const ofRoute = (text, segment = ['api', 'orders']) =>
  saidOf(route, PATH, text, { captures: { segment } });

test('a route is one endpoint({ ... })', async () => {
  const declared = 'export const route = endpoint({ read });';
  assert.deepEqual(await ofRoute(declared), []);
  says(await ofRoute('const route = 1;'), /^This file exports route\.$/);
  says(
    await ofRoute(`${declared}\nexport const limit = 5;`),
    /^This file exports route and types: limit goes in a file of its own/,
  );
  says(
    await ofRoute('export const route = ranked({ read });'),
    /^A route is declared as endpoint\(\{ \.\.\. \}\)/,
  );
  says(
    await ofRoute('export const route = endpoint(shared);'),
    /^A route is declared as endpoint/,
  );
});

test("an endpoint's folders are named as a URL is", async () => {
  const at = (...segment) =>
    ofRoute('export const route = endpoint({});', segment);
  assert.deepEqual(await at('api', 'orders', '[order]', 'top-10'), []);
  for (const name of ['toSend', 'to_send', '[order-number]', 'Top'])
    says(await at('api', name), /is a part of the URL: write it as/);
});

test('an exported schema says what it is written as', async () => {
  const ofSchema = (text) =>
    saidOf(schemas, 'src/routes/api/status/schema.ts', text);
  for (const text of [
    'export const statusSchema = z.object({}) satisfies JsonSchema;',
    'export const statusQuerySchema = z.object({}).refine(isOne) satisfies UrlSchema;',
    'const part = z.string();',
    'export const narrowing = { kind: z.string() };',
    'export const errorNamed = (code) => z.literal(code);',
    "export { ordersSchema } from '#src/shared/schemas/orders.ts';",
    'export type Status = z.infer<typeof statusSchema>;',
  ])
    assert.deepEqual(await ofSchema(text), [], text);
  for (const text of [
    'export const statusSchema = z.object({});',
    'export const statusSchema = made();',
    'const statusSchema = z.object({});\nexport { statusSchema };',
    'export const statusSchema = z.object({}) satisfies z.ZodType;',
  ])
    says(
      await ofSchema(text),
      /^statusSchema ends in `satisfies JsonSchema`, or of a URL's parameters/,
    );
  says(
    await ofSchema('export const status = z.object({}) satisfies JsonSchema;'),
    /^status is a schema: name it statusSchema\.$/,
  );
});

test('an error is given back, never thrown or caught', async () => {
  const path = 'src/shared/queries/orderOf.ts';
  const given = 'export const orderOf = () => undefined;';
  assert.deepEqual(await saidOf(errors, path, given), []);
  for (const text of [
    "export function orderOf() { throw new Error('none'); }",
    'export function orderOf() { try { read(); } finally { end(); } }',
  ])
    says(
      await saidOf(errors, path, text),
      /^Give what a request may meet back/,
    );
});
