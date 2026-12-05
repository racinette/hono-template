import { requireNone } from '../../../analysis/checks.mjs';
import { importsOf, report, sourceOf, ts } from '../../../analysis/source.mjs';

export const targets = [
  '{app,methods,types}.ts',
  '{lib/http,routes,shared}/**/*.ts',
];
export const description = 'a connection is made by a program, and given';
export const guidance = `
\`bin/shared/dependencies.ts\` makes what the API stands on, once, of its configuration: the two pools and a
client of each service. An endpoint asks them by the context its handler is given, so a test gives others.
Nothing in \`routes/\`, \`shared/\` or \`lib/http/\` calls \`fetch\` or connects to anything, and each names the few
packages it may import: one that connects is for \`src/clients/\`.
`;

const CONNECTS = /^(pg|undici|(node:)?(dgram|http2|https|net|tls))$/;
const isFetch = (node) =>
  ts.isCallExpression(node) &&
  /^(globalThis\.)?fetch$/.test(node.expression.getText());

export async function lint(ctx) {
  const file = await sourceOf(ctx);
  const why = 'Ask through a client of src/clients/, of the context.';
  requireNone(ctx, file, isFetch, 'connection', why);
  for (const { node, from, typeOnly } of importsOf(file))
    if (CONNECTS.test(from) && !typeOnly) report(ctx, node, 'connection', why);
}
