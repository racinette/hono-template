/** An endpoint: how its route is declared, what its schemas are written as, and that its errors are answers. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as described from '../../espalier/src/[...path]/described.mjs';
import * as errors from '../../espalier/src/[...path]/errors.mjs';
import * as schemas from '../../espalier/src/[...path]/schemas.mjs';
import * as endpointRoute from '../../espalier/src/routes/[segment]+/route.ts.mjs';
import * as endpointSchema from '../../espalier/src/routes/[segment]+/schema.ts.mjs';
import * as endpointTypes from '../../espalier/src/routes/[segment]+/types.ts.mjs';
import * as typesUsed from '../../espalier/src/routes/[...path]/types-used.mjs';
import { saidOf, saidOfAll, says } from './rules.mjs';

const PATH = 'src/routes/api/orders/GET/route.ts';
const ofRoute = (text, segment = ['api', 'orders', 'GET']) =>
  saidOf(endpointRoute, PATH, text, { captures: { segment } });

test("a route is one call of a method's function", async () => {
  for (const method of ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'])
    assert.deepEqual(
      await ofRoute(`export const route = ${method}({ handle });`),
      [],
    );
  // One of a set that is behind other middlewares, or none.
  assert.deepEqual(
    await ofRoute('export const route = open.GET({ handle });'),
    [],
  );
  const declared = 'export const route = GET({ handle });';
  says(await ofRoute('const route = 1;'), /^This file exports route\.$/);
  says(
    await ofRoute(`${declared}\nexport const limit = 5;`),
    /^This file exports route and types: limit goes in a file of its own/,
  );
  for (const other of [
    "endpoint('POST', {}, { handle })",
    'ranked({ handle })',
    'GET(shared)',
    "{ method: 'POST', handle }",
    'open.ranked({ handle })',
    'sets.open.GET({ handle })',
  ])
    says(
      await ofRoute(`export const route = ${other};`),
      /^A route is declared as GET\(\{ \.\.\. \}\), with another method of/,
    );
});

test("an endpoint's folders are named as a URL is, and the last is its method", async () => {
  const at = (...segment) => ofRoute('export const route = GET({});', segment);
  for (const method of ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'])
    assert.deepEqual(
      await at('api', 'orders', '[order]', 'top-10', method),
      [],
    );
  for (const name of ['toSend', 'to_send', '[order-number]', 'Top', 'GET'])
    says(await at('api', name, 'GET'), /is a part of the URL: write it as/);
  for (const name of ['orders', '[order]', 'get', 'HEAD'])
    says(await at('api', name), /^An endpoint is in the folder of its method/);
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
    "export { ordersSchema } from '#src/shared/schemas/orders.js';",
    'export type Status = z.infer<typeof statusSchema>;',
    'export const WINDOWS = Object.freeze({ short: 60 } satisfies Record<z.infer<typeof statusSchema>, number>);',
    'export const WINDOWS = Object.freeze<Record<z.infer<typeof statusSchema>, number>>({ short: 60 });',
    'export const read = make((value: z.infer<typeof statusSchema>) => value);',
    'export const WINDOWS = { short: 60 } satisfies Record<z.infer<typeof statusSchema>, number>;',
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
  says(
    await ofSchema('const limit = z.coerce.number().int();'),
    /^Say how it is written: a number of a URL is wholeNumber/,
  );
  assert.deepEqual(
    await ofSchema(
      'const nameSchema = z.codec(z.string(), z.string(), { decode: lower, encode: same });',
    ),
    [],
  );
  for (const [text, method] of [
    ['z.string().transform((text) => text.length)', 'transform'],
    ['z.transform((text) => text.length)', 'transform'],
    ['z.preprocess(trimmed, z.string())', 'preprocess'],
  ])
    says(
      await ofSchema(`const lengthSchema = ${text};`),
      new RegExp(`^\\.${method}\\(\\) goes one way.* make it a codec`),
    );
});

test('an object is a schema of its own, and never written inside another', async () => {
  const ofSchema = (text) =>
    saidOf(schemas, 'src/routes/api/orders/GET/schema.ts', text);
  for (const text of [
    'const itemSchema = z.object({ a: z.string() }).readonly().describe("");',
    'const itemsSchema = z.array(itemSchema).readonly();',
    'const oldSchema = (z.strictObject(facts).partial() satisfies JsonSchema);',
    'const tagsSchema = z.object({ tags: z.array(z.string()) });',
    'const errorNamed = (code) => z.object({ error: z.literal(code) }).readonly();',
    'const endpoint = ({ query }) => ({ query: query ?? z.strictObject({}) });',
  ])
    assert.deepEqual(await ofSchema(text), [], text);
  for (const inside of [
    'z.array(z.object({}))',
    'z.object({ item: z.object({}).nullable() })',
    'itemSchema.extend({ item: z.strictObject({}) })',
    'z.union([z.looseObject({}), z.null()])',
    'z.lazy(() => z.object({}))',
    'cursorOf(z.object({}))',
    'itemSchema.and(z.object({}))',
    '{ item: z.object({}) }',
    '[z.object({})]',
  ])
    says(
      await ofSchema(`const orderSchema = ${inside};`),
      /^Make this object a constant of its own, named \.\.\.Schema/,
    );
});

test('an object says what it does with unknown fields as it is made, and is not reshaped once refined', async () => {
  const shared = {
    'src/shared/schemas/orders.ts':
      'const checked = z.object({}).refine(isOne);\nexport const orderSchema = checked.describe("One.");\nexport const plainSchema = z.object({});',
  };
  const ofSchema = (text) =>
    saidOf(
      schemas,
      'src/routes/api/orders/GET/schema.ts',
      `import { orderSchema, plainSchema } from '#src/shared/schemas/orders.js';\nconst refinedSchema = z.strictObject(facts).refine(isOne);\n${text}`,
      shared,
    );
  for (const text of [
    'const aSchema = z.strictObject(facts).partial().refine(isOne);',
    'const aSchema = plainSchema.partial().pick({ a: true }).omit({ b: true }).extend(facts);',
    'const aSchema = refinedSchema.safeExtend(facts).optional();',
    'const text = name.strip(1);',
  ])
    assert.deepEqual(await ofSchema(text), [], text);
  for (const method of ['strict', 'loose', 'passthrough', 'strip'])
    says(
      await ofSchema(`const aSchema = z.object({}).${method}();`),
      new RegExp(
        `is said as it is made: z\\..*, and no \\.${method}\\(\\) after\\.$`,
      ),
    );
  for (const [text, method] of [
    ['z.object({}).refine(isOne).partial()', 'partial'],
    [
      "z.object({}).superRefine(isOne).describe('A.').pick({ a: true })",
      'pick',
    ],
    ['refinedSchema.omit({ a: true })', 'omit'],
    ['refinedSchema.extend(facts)', 'extend'],
    ['orderSchema.partial()', 'partial'],
  ])
    says(
      await ofSchema(`const aSchema = ${text};`),
      new RegExp(
        `^This object has a \\.refine\\(\\) already, and zod throws at \\.${method}\\(\\) of one`,
      ),
    );
});

test('each schema, object and field the API shows has a description, its own or of what it is', async () => {
  const shared = {
    'src/shared/schemas/stored.ts':
      'export const momentSchema = z.codec(z.iso.datetime(), z.date(), {}) satisfies JsonSchema;',
    'src/shared/schemas/orders.ts': `
      export const numberSchema = momentSchema.describe('Its number.') satisfies JsonSchema;
      export const facts = { note: z.string().describe('A note.').optional(), mute: z.string() };`,
  };
  const ofSchema = (text, path = 'src/routes/api/orders/GET/schema.ts') =>
    saidOf(
      described,
      path,
      `import { momentSchema } from '#src/shared/schemas/stored.js';
      import { facts, numberSchema as number } from '#src/shared/schemas/orders.js';
      ${text}`,
      shared,
    );
  const object = (fields) =>
    `export const answerSchema = z.object({ ${fields} }).readonly().describe('It.') satisfies JsonSchema;`;
  for (const text of [
    object("a: z.string().describe('A.').nullable().default(null)"),
    object("at: momentSchema.describe('When.'), number, other: number"),
    object('...facts, note: facts.note'),
    object("get parts() { return z.array(answerSchema).describe('In it.'); }"),
    `const itemSchema = z.object({}).describe('An item.'); ${object('item: itemSchema.nullable()')}`,
    "export const answerSchema = orderSchema.unwrap().extend({ at: momentSchema.describe('When.') }).describe('It.') satisfies JsonSchema;",
    "export const orderSentSchema = errorNamed('orderSent', 'It is sent.') satisfies JsonSchema;",
    "export { orderSchema as answerSchema } from '#src/shared/schemas/orders.js';",
    `const placeSchema = z.object({ at: momentSchema.describe('When.') }).describe('Where it ended.');
     const cursorSchema = cursorOf(placeSchema);
     ${object("next: cursorSchema.nullable().describe('The next.')")}`,
    "export const WINDOWS = { '1m': { bucket: 60, length: 3600 }, '5m': { bucket: 300, length: 7200 } };",
    "export const WINDOWS = { '1m': { bucket: 60 } } satisfies Record<z.infer<typeof number>, { bucket: number }>;",
    "const LABELS = { a: 'Alpha', b: 'Beta' } as const;",
  ])
    assert.deepEqual(await ofSchema(text), [], text);

  for (const [text, name] of [
    [
      'export const querySchema = z.strictObject({}) satisfies UrlSchema;',
      'querySchema',
    ],
    [
      'export const answerSchema = z.array(itemSchema) satisfies JsonSchema;',
      'answerSchema',
    ],
    [
      "export const answerSchema = z.object({}).describe('').readonly();",
      'answerSchema',
    ],
    [
      "export const answerSchema = z.object({}).describe('It.').extend({});",
      'answerSchema',
    ],
    ['const itemSchema = z.object({}).readonly();', 'itemSchema'],
    ['const made = () => z.object({});', 'This object'],
    [object('a: z.string()'), 'a'],
    [object("a: z.array(z.string().describe('A.'))"), 'a'],
    [object('at: momentSchema.nullable()'), 'at'],
    [object('a: facts.mute'), 'a'],
    [object('a: unknownSchema'), 'a'],
    [object('get a() { return z.array(answerSchema); }'), 'a'],
    [
      "export const answerSchema = x.extend({ a: z.string() }).describe('It.');",
      'a',
    ],
    ['const facts = { a: z.string() };', 'a'],
    ['const fields = { a: momentSchema };', 'a'],
    [
      "const fields = { a: unknown }; export const answerSchema = z.object(fields).describe('It.');",
      'a',
    ],
    [
      "const fields = { a: unknown }; export const answerSchema = z.object({ ...fields }).describe('It.');",
      'a',
    ],
    ["const fields = { a: z.string().describe('A.'), b: unknown };", 'b'],
    [
      `const cursorSchema = cursorOf(placeSchema); ${object('next: cursorSchema.nullable()')}`,
      'next',
    ],
  ])
    says(
      await ofSchema(text),
      new RegExp(`^${name} has no description: end it in \\.describe`),
    );

  // What is stored means another thing in each field.
  const stored = shared['src/shared/schemas/stored.ts'];
  const at = (file) =>
    saidOf(described, `src/shared/schemas/${file}.ts`, stored);
  assert.deepEqual(await at('stored'), []);
  assert.deepEqual(await at('stored.wire'), []);
  says(await at('orders'), /^momentSchema has no description/);
  says(await at('orders.wire'), /^momentSchema has no description/);
});

test('what is thrown is caught, or passed on as it was caught', async () => {
  const said = (text) =>
    saidOf(errors, 'src/routes/api/orders/POST/route.ts', text);
  for (const text of [
    'export const orderOf = () => undefined;',
    `async () => {
      try {
        await db.transaction().execute(async (tx) => { throw new SoldOut(); });
      } catch (error) {
        if (error instanceof SoldOut) return reply(409, soldOut);
        throw error;
      }
    }`,
    'try { try { throw new SoldOut(); } finally { end(); } } catch { answer(); }',
    'try { try { ask(); } catch { throw new SoldOut(); } } catch { answer(); }',
  ])
    assert.deepEqual(await said(text), [], text);
  for (const text of [
    'function orderOf() { throw new SoldOut(); }',
    'db.transaction().execute(async (tx) => { throw new SoldOut(); });',
    'try { throw new SoldOut(); } finally { end(); }',
    'try { ask(); } catch (error) { throw new SoldOut(); }',
    'try { ask(); } catch { throw error; }',
    'try { ask(); } catch (error) { answer(); } finally { throw error; }',
  ])
    says(await said(text), /^Catch it: put it in a try whose catch gives/);
});

test("an endpoint's schemas have the names of every endpoint's, and its errors their codes", async () => {
  const ofSchema = (text) =>
    saidOf(endpointSchema, 'src/routes/api/orders/GET/schema.ts', text, {
      captures: { segment: ['api', 'orders', 'GET'] },
    });
  for (const text of [
    ...['params', 'query', 'body', 'answer'].map(
      (name) => `export const ${name}Schema = z.strictObject({});`,
    ),
    "export { orderSchema as answerSchema } from '#src/shared/schemas/orders.js';",
    "export const orderSentSchema = errorNamed('orderSent', 'It is sent.') satisfies JsonSchema;",
    "export const orderSentSchema = errorNamed('orderSent', 'It is sent.').unwrap().extend({}) satisfies JsonSchema;",
    'const cursorSchema = cursorOf(placeSchema);',
    // Several errors together are named for what they are.
    "export const noOrderSchema = z.discriminatedUnion('error', [errorNamed('orderGone', 'It is gone.'), errorNamed('orderUnknown', 'It is none.')]) satisfies JsonSchema;",
    // What a client needs of this endpoint alone is here beside them.
    'export const lineSchema = z.object({}) satisfies JsonSchema;',
    'export const MOST_LINES = 50;',
    'export const totalOf = (lines) => lines.length;',
    "export { orderSchema } from '#src/shared/schemas/orders.js';",
  ])
    assert.deepEqual(await ofSchema(text), [], text);
  says(
    await ofSchema("export const sentSchema = errorNamed('orderSent', '');"),
    /^sentSchema is the error orderSent: name it orderSentSchema\.$/,
  );
  says(
    await ofSchema(
      "export const sentSchema = z.union([errorNamed('orderSent', ''), errorNamed('orderSent', 'Again.')]);",
    ),
    /^sentSchema is the error orderSent: name it orderSentSchema\.$/,
  );
});

test('a route reads a request by the schemas of its own schema.ts', async () => {
  const said = (
    route,
    schema,
    taken = 'paramsSchema, querySchema, bodySchema',
  ) =>
    saidOf(
      endpointRoute,
      'src/routes/api/orders/POST/route.ts',
      `import { ${taken} } from './schema.js';\nexport const route = POST({ ${route} });`,
      {
        captures: { segment: ['api', 'orders', 'POST'] },
        'src/routes/api/orders/POST/schema.ts': schema,
      },
    );
  const all = ['params', 'query', 'body']
    .map((part) => `export const ${part}Schema = z.strictObject({});`)
    .join('\n');
  assert.deepEqual(
    await said(
      'params: paramsSchema, query: querySchema, body: bodySchema',
      all,
    ),
    [],
  );
  assert.deepEqual(
    await said('answers: {}', 'export const answerSchema = 1;'),
    [],
  );
  says(
    await said('params: paramsSchema, body: bodySchema', all),
    /^Its schema\.ts has querySchema, and the route does not read by it: write `query: querySchema`\.$/,
  );
  for (const other of [
    'body: paramsSchema',
    'body: bodySchema.partial()',
    'body',
  ])
    says(
      await said(`params: paramsSchema, query: querySchema, ${other}`, all),
      /^What it reads its body by is bodySchema of its schema\.ts: write `body: bodySchema`\.$/,
    );
  says(
    await said(
      'params: paramsSchema, query: querySchema, body: bodySchema',
      all,
      'paramsSchema, querySchema, answerSchema as bodySchema',
    ),
    /^What it reads its body by is bodySchema of its schema\.ts/,
  );
});

test("an endpoint's parameters are those of its path", async () => {
  const shared = {
    'src/shared/schemas/orders.ts':
      'const fields = z.object({ order: z.string() });\nexport const orderParamsSchema = fields.describe("One.") satisfies UrlSchema;',
  };
  const said = (text, ...segment) =>
    saidOf(endpointSchema, 'src/routes/api/orders/GET/schema.ts', text, {
      captures: { segment: ['api', ...segment, 'GET'] },
      ...shared,
    });
  const given =
    "export { orderParamsSchema as paramsSchema } from '#src/shared/schemas/orders.js';";
  const own = (fields) =>
    `export const paramsSchema = z.object({ ${fields} }).describe('One.') satisfies UrlSchema;`;
  assert.deepEqual(await said('', 'orders'), []);
  assert.deepEqual(await said(own(''), 'orders'), []);
  assert.deepEqual(await said(given, 'orders', '[order]'), []);
  assert.deepEqual(
    await said(own('order: a, line: b'), '[order]', 'lines', '[line]'),
    [],
  );
  says(
    await said(given, 'orders', '[number]'),
    /^The path has the parameters number, and paramsSchema reads order: name them alike\.$/,
  );
  says(
    await said(given, 'orders'),
    /^The path has the parameters none, and paramsSchema reads order/,
  );
  says(
    await said('', 'orders', '[order]'),
    /^The path has the parameters order, and paramsSchema reads none/,
  );
  for (const unread of [
    'export const paramsSchema = made();',
    'export const paramsSchema = z.object({ ...fields });',
    "export { otherSchema as paramsSchema } from '#src/shared/schemas/orders.js';",
  ])
    says(
      await said(unread, 'orders', '[order]'),
      /^paramsSchema is written as z\.object\(\{ \.\.\. \}\)/,
    );
});

test('a query or a body drops nothing it does not know', async () => {
  const shared = {
    'src/shared/schemas/orders.ts': `
      export const facts = { note: z.string() };
      export const lineSchema = z.object({ size: z.number() });
      export const strictLineSchema = z.strictObject({ size: z.number() });`,
  };
  const said = (text) =>
    saidOf(
      endpointSchema,
      'src/routes/api/orders/POST/schema.ts',
      `import { facts, lineSchema, strictLineSchema } from '#src/shared/schemas/orders.js';\n${text}`,
      { captures: { segment: ['api', 'orders', 'POST'] }, ...shared },
    );
  for (const text of [
    'export const bodySchema = z.strictObject(facts).partial();',
    'export const bodySchema = z.strictObject({ lines: z.array(strictLineSchema) });',
    'export const bodySchema = z.object({}).catchall(z.string());',
    'export const bodySchema = z.looseObject({});',
    'export const bodySchema = z.record(z.string(), z.number());',
    'export const answerSchema = z.object({ line: lineSchema });',
    'export const paramsSchema = z.object({});',
    `const placeSchema = z.strictObject({ at: z.string() });
     const cursorSchema = cursorOf(placeSchema);
     export const querySchema = z.strictObject({ after: cursorSchema.optional() });`,
  ])
    assert.deepEqual(await said(text), [], text);
  for (const text of [
    'export const bodySchema = z.object({});',
    'export const bodySchema = z.object({ a: z.string() }).nullable();',
    'const itemSchema = z.object({});\nexport const bodySchema = z.strictObject({ items: z.array(itemSchema) });',
    'const itemSchema = z.object({});\nconst itemsSchema = z.array(itemSchema);\nexport const bodySchema = z.union([strictLineSchema, itemsSchema]);',
  ])
    says(
      await said(text),
      /^bodySchema drops a field it does not know, so a misspelt one is lost: make this object with z\.strictObject\.$/,
    );
  says(
    await said(
      'export const bodySchema = z.strictObject({ line: lineSchema });',
    ),
    /^bodySchema drops a field .* make the object of src\/shared\/schemas\/orders\.ts with z\.strictObject\.$/,
  );
  says(
    await said('export const querySchema = z.object({});'),
    /^querySchema drops a parameter it does not know/,
  );
});

test("an endpoint's types are those of its schemas, and each is used", async () => {
  const path = 'src/routes/api/orders/POST/types.ts';
  const body =
    "import type { bodySchema } from './schema.js';\nexport type Body = z.infer<typeof bodySchema>;";
  assert.deepEqual(await saidOf(endpointTypes, path, body), []);
  says(
    await saidOf(endpointTypes, path, `${body}\nexport type NewOrder = Body;`),
    /^An endpoint's types are Params, Query, Body, Answer: NewOrder is none\.$/,
  );
  const tree = {
    [path]: body,
    'src/routes/api/orders/POST/queries.ts':
      "import type { Body } from './types.js';",
  };
  assert.deepEqual(await saidOfAll(typesUsed, tree, [path]), []);
  tree['src/routes/api/orders/POST/queries.ts'] = '';
  says(
    await saidOfAll(typesUsed, tree, [path]),
    /types\.ts: Nothing imports Body: take it out\.$/,
  );
});
