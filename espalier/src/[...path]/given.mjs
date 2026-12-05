import { requireNone } from '../../../analysis/checks.mjs';
import { importsOf, report, sourceOf, ts } from '../../../analysis/source.mjs';

export const targets = ['**/*.ts'];
export const description =
  'only a program reads the environment or makes a log';
export const guidance = `
\`process.env\` is used in \`bin/\` alone, and \`pino\` there and in \`lib/programs/\`, which makes a program's logger. A program reads its environment once, whole, by
\`envOf(schema, process.env)\` of \`src/lib/settings/env.ts\`, with its own schema of \`src/envs/\`, and makes its logger, and gives everything else what it needs of
them.
`;

const isProcess = (node) => /^(globalThis\.)?process$/.test(node?.getText());
/** `process.env`, `process['env']` or `const { env } = process`. */
const isEnvironment = (node) =>
  (ts.isPropertyAccessExpression(node) &&
    node.name.text === 'env' &&
    isProcess(node.expression)) ||
  (ts.isElementAccessExpression(node) &&
    /^.env.$/.test(node.argumentExpression.getText()) &&
    isProcess(node.expression)) ||
  (ts.isBindingElement(node) &&
    (node.propertyName ?? node.name).getText() === 'env' &&
    isProcess(node.parent.parent.initializer));

export async function lint(ctx) {
  const file = await sourceOf(ctx);
  // What every program does is the library's, and reads no environment either.
  if (ctx.path.startsWith('src/lib/programs/'))
    return requireNone(
      ctx,
      file,
      isEnvironment,
      'environment',
      'A program in src/bin/ reads the environment, and gives what is in it.',
    );
  if (ctx.path.startsWith('src/bin/'))
    return requireNone(
      ctx,
      file,
      (node) =>
        isEnvironment(node) &&
        !(
          ts.isCallExpression(node.parent) &&
          node.parent.expression.getText() === 'envOf' &&
          node.parent.arguments[1] === node
        ),
      'environment',
      'A program reads its environment whole and once: envOf(schema, process.env), of src/lib/settings/env.ts.',
    );
  requireNone(
    ctx,
    file,
    isEnvironment,
    'environment',
    'A program in src/bin/ reads the environment, and gives what is in it.',
  );
  for (const { node, from, typeOnly } of importsOf(file)) {
    if (/^(node:)?process$/.test(from))
      report(
        ctx,
        node,
        'environment',
        'process is for the programs in src/bin/.',
      );
    if (from === 'pino' && !typeOnly)
      report(
        ctx,
        node,
        'log',
        'A program in src/bin/ makes the logger, and gives it.',
      );
  }
}
